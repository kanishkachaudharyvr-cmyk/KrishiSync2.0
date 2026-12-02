import os
import re
import io
import json
import base64
import logging
from typing import Any, Dict, Optional
import httpx
import numpy as np
from PIL import Image

from market_intel import lookup_crop_meta

logger = logging.getLogger("KrishiSync.AI")

LANG_BCP47 = {
    "en": "en-IN",
    "hi": "hi-IN",
    "mr": "mr-IN",
    "gu": "gu-IN",
}

CROP_SYNONYMS = {
    "onion": ["onion", "red onion", "कांदा", "प्याज", "kanda", "pyaz", "dungri", "ડુંગળી"],
    "Red Onion": ["red onion", "onion", "कांदा", "प्याज", "kanda", "pyaz"],
    "Vine Tomato": ["tomato", "vine tomato", "टमाटर", "टोमॅटो", "tamatar", "ટામેટા"],
    "Sharbati Wheat": ["wheat", "sharbati wheat", "गेहूं", "गहू", "gehu", "gahu", "ઘઉં"],
    "Alphonso Mango": ["mango", "alphonso", "हापूस", "आम", "आंबा", "hapus", "aam", "કેરી"],
    "Tender Okra": ["okra", "bhindi", "ladyfinger", "भिंडी", "भेंडी", "ભીંડા"],
    "Chipsona Potato": ["potato", "आलू", "बटाटा", "aloo", "batata", "બટાકા"],
    "Grand Naine Banana": ["banana", "केला", "केळी", "kela", "keli", "કેળા"],
    "Cotton": ["cotton", "कपास", "कापूस", "kapas"],
    "A2 Cow Milk": ["milk", "दूध", "doodh"],
}


def _strip_data_url(data_url: str) -> tuple[bytes, str]:
    if data_url.startswith("data:"):
        header, b64 = data_url.split(",", 1)
        mime = header.split(";")[0].replace("data:", "") or "image/jpeg"
        return base64.b64decode(b64), mime
    return base64.b64decode(data_url), "image/jpeg"


def _local_cv_inspect_image(image_bytes: bytes, crop_hint: str = "") -> Dict[str, Any]:
    """
    Deterministic Pillow + NumPy visual quality analyzer when GEMINI_API_KEY is not configured.
    Computes HSV color uniformity, ripeness hue balance, dark-blemish pixel ratio, and edge sharpness.
    """
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img.thumbnail((320, 320))
    arr = np.asarray(img, dtype=np.float32) / 255.0

    hsv_img = img.convert("HSV")
    hsv = np.asarray(hsv_img, dtype=np.float32)
    h_chan = hsv[:, :, 0] / 255.0 * 360.0  # degrees
    s_chan = hsv[:, :, 1] / 255.0
    v_chan = hsv[:, :, 2] / 255.0

    # Blemish / dark rot ratio (very low value or muddy brown-black regions)
    dark_mask = (v_chan < 0.22) & (s_chan < 0.65)
    blemish_pct = float(np.mean(dark_mask) * 100.0)

    # Color vibrancy & uniformity
    mean_sat = float(np.mean(s_chan))
    sat_std = float(np.std(s_chan))

    # Sharpness proxy via horizontal + vertical gradient energy
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    gx = np.abs(np.diff(gray, axis=1)).mean()
    gy = np.abs(np.diff(gray, axis=0)).mean()
    sharpness = float((gx + gy) * 100.0)

    # Crop inference if hint missing, from dominant hue
    inferred_crop = crop_hint.strip()
    if not inferred_crop:
        mean_r, mean_g, mean_b = float(arr[:, :, 0].mean()), float(arr[:, :, 1].mean()), float(arr[:, :, 2].mean())
        red_ratio = float(np.mean((h_chan < 22) | (h_chan > 335)))
        green_ratio = float(np.mean((h_chan >= 65) & (h_chan <= 165) & (s_chan > 0.2)))
        yellow_ratio = float(np.mean((h_chan >= 25) & (h_chan < 65) & (s_chan > 0.25)))
        if red_ratio > 0.35 and mean_r > mean_g * 1.15:
            inferred_crop = "Vine Tomato"
        elif green_ratio > 0.32:
            inferred_crop = "Tender Okra"
        elif yellow_ratio > 0.35:
            inferred_crop = "Alphonso Mango"
        elif mean_r > mean_b * 1.12 and mean_sat < 0.45:
            inferred_crop = "Red Onion"
        else:
            inferred_crop = "Fresh Produce"

    meta = lookup_crop_meta(inferred_crop)
    base_shelf = int(meta["base_shelf"])

    # Score 0..100
    score = 88.0 - (blemish_pct * 2.1) + min(10.0, mean_sat * 16.0) - min(12.0, sat_std * 20.0)
    if sharpness < 1.8:
        score -= 4.0
    score = max(35.0, min(97.0, score))

    if score >= 76.0 and blemish_pct < 7.0:
        grade = "Grade A"
        shelf_days = max(2, base_shelf)
        price_mult = 1.14
        routing = "Direct B2B HoReCa / Urban Basket (high visual uniformity)"
    elif score >= 58.0:
        grade = "Grade B"
        shelf_days = max(1, int(round(base_shelf * 0.7)))
        price_mult = 1.0
        routing = "Shared-Route Kirana / Mess Bulk Sale (dispatch within 24–36h)"
    else:
        grade = "Grade C"
        shelf_days = max(1, int(round(base_shelf * 0.4)))
        price_mult = 0.82
        routing = "Local same-day processing / rapid clearance lot"

    rec_price = round(min(meta["retail_kg"] * 0.78, meta["mandi_kg"] * 1.25) * price_mult, 1)
    confidence = round(min(0.95, 0.72 + (score / 400.0)), 2)

    notes = (
        f"Visual CV scan: {blemish_pct:.1f}% dark-spot area, {mean_sat * 100:.0f}% color vibrancy, "
        f"sharpness index {sharpness:.1f}. Estimated {shelf_days}-day transit window."
    )

    return {
        "detected_crop": inferred_crop.title(),
        "local_name": meta["local"],
        "category": meta["category"],
        "emoji": meta["emoji"],
        "quality_grade": grade,
        "visual_defects": "Minimal surface blemishes" if blemish_pct < 6 else f"Moderate dark/bruised area (~{blemish_pct:.1f}%)",
        "estimated_shelf_life_days": shelf_days,
        "recommended_price_per_kg": rec_price,
        "mandi_benchmark_per_kg": meta["retail_kg"],
        "routing_recommendation": routing,
        "ai_grade_notes": notes,
        "confidence": confidence,
        "analysis_mode": "local-cv-inspector",
    }


async def analyze_crop_image(
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
    crop_hint: str = "",
    farmer_note: str = "",
) -> Dict[str, Any]:
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=gemini_key)
            prompt = (
                "You are an expert Indian agricultural produce quality grader for KrishiSync.\n"
                f"Farmer hint (optional): '{crop_hint}'. Farmer note: '{farmer_note}'.\n"
                "Inspect the produce image and return ONLY valid JSON with these exact keys:\n"
                "{\n"
                '  "detected_crop": "string (English common name, e.g. Red Onion, Vine Tomato)",\n'
                '  "local_name": "string (Hindi/Marathi local name)",\n'
                '  "category": "Vegetables | Fruits | Grains | Dairy",\n'
                '  "emoji": "single produce emoji",\n'
                '  "quality_grade": "Grade A | Grade B | Grade C",\n'
                '  "visual_defects": "concise summary of bruising, moisture, size uniformity, rot",\n'
                '  "estimated_shelf_life_days": integer,\n'
                '  "recommended_price_per_kg": number (realistic Indian farm-gate direct INR/kg),\n'
                '  "mandi_benchmark_per_kg": number (typical urban retail/mandi-chain INR/kg),\n'
                '  "routing_recommendation": "string (e.g. Direct HoReCa B2B vs Shared Kirana vs Same-day local)",\n'
                '  "ai_grade_notes": "1-2 sentence buyer-facing quality verification note",\n'
                '  "confidence": number between 0 and 1\n'
                "}"
            )
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                    prompt,
                ],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            parsed = json.loads(response.text)
            parsed["analysis_mode"] = "gemini-2.5-flash-vision"
            return parsed
        except Exception as exc:
            logger.warning(f"Gemini vision failed, falling back to local CV inspector: {exc}")

    return _local_cv_inspect_image(image_bytes, crop_hint=crop_hint)


async def transcribe_speech_sarvam(audio_file_path: str, language_hint: str = "unknown") -> Optional[str]:
    key = os.getenv("SARVAM_API_KEY", "").strip()
    if not key or key == "your-sarvam-api-key":
        return None

    url = "https://api.sarvam.ai/speech-to-text"
    headers = {"api-subscription-key": key}
    try:
        with open(audio_file_path, "rb") as f:
            files = {"file": (os.path.basename(audio_file_path), f, "audio/wav")}
            data = {"model": "saaras:v3", "mode": "translate"}
            if language_hint and language_hint != "unknown":
                data["language_code"] = LANG_BCP47.get(language_hint, language_hint)
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(url, headers=headers, files=files, data=data)
                if resp.status_code == 200:
                    transcript = resp.json().get("transcript", "").strip()
                    if transcript:
                        return transcript
    except Exception as exc:
        logger.warning(f"Sarvam STT error: {exc}")
    return None


async def synthesize_speech_sarvam(text: str, lang_code: str = "en") -> Optional[str]:
    key = os.getenv("SARVAM_API_KEY", "").strip()
    if not key or key == "your-sarvam-api-key" or not text.strip():
        return None

    url = "https://api.sarvam.ai/text-to-speech"
    headers = {"api-subscription-key": key, "Content-Type": "application/json"}
    payload = {
        "inputs": [text[:450]],
        "target_language_code": LANG_BCP47.get(lang_code, "en-IN"),
        "speaker": "anushka",
        "model": "bulbul:v2",
        "enable_preprocessing": True,
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code == 200:
                audios = resp.json().get("audios") or []
                if audios:
                    return f"data:audio/wav;base64,{audios[0]}"
    except Exception as exc:
        logger.warning(f"Sarvam TTS error: {exc}")
    return None


def _extract_crop_from_text(text_lower: str) -> str:
    for canonical, terms in CROP_SYNONYMS.items():
        for term in terms:
            if term.lower() in text_lower:
                return canonical
    return "Onion"


def _clean_search_keyword(text: str) -> str:
    text_lower = text.lower()
    for canonical, terms in CROP_SYNONYMS.items():
        for term in terms:
            if term.lower() in text_lower:
                # Return clean root word that matches both "Red Onion" and "Onion"
                if "onion" in canonical.lower():
                    return "Onion"
                if "tomato" in canonical.lower():
                    return "Tomato"
                if "wheat" in canonical.lower():
                    return "Wheat"
                if "mango" in canonical.lower():
                    return "Mango"
                if "okra" in canonical.lower():
                    return "Okra"
                if "potato" in canonical.lower():
                    return "Potato"
                if "banana" in canonical.lower():
                    return "Banana"
                if "milk" in canonical.lower():
                    return "Milk"
                return canonical
    return ""


async def parse_multilingual_intent(
    query: str,
    farmer_name: str,
    state: str,
    reply_lang: str = "en",
) -> Dict[str, Any]:
    """
    Uses Gemini 2.5 Flash structured JSON output when GEMINI_API_KEY is available,
    otherwise uses deterministic multilingual NLP rules covering Hindi, Marathi, Gujarati, and English.
    """
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=gemini_key)
            prompt = (
                "You are KrishiSync AI, a multilingual agricultural supply-chain co-pilot.\n"
                f"User ({farmer_name}, {state}) said: \"{query}\"\n"
                f"Respond in language code: '{reply_lang}' (en=English, hi=Hindi, mr=Marathi, gu=Gujarati).\n"
                "Extract structured intent and return ONLY valid JSON:\n"
                "{\n"
                '  "intent": "sell_list | buy_search | arbitrage | weather | pool_logistics",\n'
                '  "crop_name": "English crop name e.g. Red Onion, Vine Tomato, Sharbati Wheat",\n'
                '  "search_keyword": "short 1-word crop/village keyword for market search e.g. Tomato, Nashik",\n'
                '  "quantity_kg": number (convert quintals * 100),\n'
                '  "price_per_kg": number (optional, 0 if unspecified),\n'
                '  "reply": "helpful 1-2 sentence spoken response in target language"\n'
                "}"
            )
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
            parsed = json.loads(resp.text)
            parsed["ai_engine"] = "gemini-2.5-flash"
            return parsed
        except Exception as exc:
            logger.warning(f"Gemini intent extraction failed, using local NLP: {exc}")

    # Deterministic Multilingual NLP fallback
    text_lower = query.lower()
    crop = _extract_crop_from_text(text_lower)
    keyword = _clean_search_keyword(query)
    nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", text_lower)]
    qty = nums[0] if nums else 50.0
    if "quintal" in text_lower or "क्विंटल" in text_lower:
        qty *= 100.0
    price = nums[1] if len(nums) > 1 else 0.0

    if any(w in text_lower for w in ["sell", "list", "harvest", "बेचना", "विक्री", "वेच", "लिस्ट"]):
        intent = "sell_list"
    elif any(w in text_lower for w in ["pool", "pickup", "truck", "tempo", "route", "गाड़ी", "पिकअप", "वाहतूक"]):
        intent = "pool_logistics"
    elif any(w in text_lower for w in ["weather", "rain", "spoilage", "मौसम", "पाऊस", "बारिश", "હવામાન"]):
        intent = "weather"
    elif any(w in text_lower for w in ["price", "mandi", "arbitrage", "rate", "profit", "भाव", "दाम", "मंडी", "दर"]):
        intent = "arbitrage"
    else:
        intent = "buy_search"

    return {
        "intent": intent,
        "crop_name": crop,
        "search_keyword": keyword or crop.split(" ")[-1],
        "quantity_kg": qty,
        "price_per_kg": price,
        "reply": "",
        "ai_engine": "multilingual-nlp",
    }
