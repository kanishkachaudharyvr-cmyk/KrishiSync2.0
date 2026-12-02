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


def _clean_env(name: str) -> str:
    return os.getenv(name, "").strip().strip('"').strip("'")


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

    # Center-crop 70% region focuses on produce crate and reduces background vignette bias
    h_px, w_px, _ = arr.shape
    y0, y1 = int(h_px * 0.15), max(int(h_px * 0.85), 1)
    x0, x1 = int(w_px * 0.15), max(int(w_px * 0.85), 1)
    fg_hsv = hsv[y0:y1, x0:x1]
    fg_h = fg_hsv[:, :, 0] / 255.0 * 360.0
    fg_s = fg_hsv[:, :, 1] / 255.0
    fg_v = fg_hsv[:, :, 2] / 255.0

    # Foreground produce pixels vs dark studio/soil background
    produce_mask = (fg_s > 0.14) | (fg_v > 0.24)
    if float(np.mean(produce_mask)) < 0.12:
        produce_mask = np.ones_like(fg_v, dtype=bool)

    # Dark rot / spot ratio strictly inside produce region (low value + dull brownish saturation)
    rot_mask = (fg_v < 0.24) & (fg_s > 0.12) & (fg_s < 0.58) & produce_mask
    blemish_pct = float(np.sum(rot_mask) / max(1, np.sum(produce_mask)) * 100.0)

    # Color vibrancy & uniformity across produce pixels
    mean_sat = float(np.mean(fg_s[produce_mask]))
    sat_std = float(np.std(fg_s[produce_mask]))

    # Sharpness proxy via horizontal + vertical gradient energy
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    gx = np.abs(np.diff(gray, axis=1)).mean()
    gy = np.abs(np.diff(gray, axis=0)).mean()
    sharpness = float((gx + gy) * 100.0)

    # Crop inference if hint missing, from dominant hue
    inferred_crop = crop_hint.strip()
    if not inferred_crop:
        mean_r, mean_g, mean_b = float(arr[:, :, 0].mean()), float(arr[:, :, 1].mean()), float(arr[:, :, 2].mean())
        red_ratio = float(np.mean((fg_h < 22) | (fg_h > 335)))
        green_ratio = float(np.mean((fg_h >= 65) & (fg_h <= 165) & (fg_s > 0.2)))
        yellow_ratio = float(np.mean((fg_h >= 25) & (fg_h < 65) & (fg_s > 0.25)))
        if red_ratio > 0.35 and mean_r > mean_g * 1.15:
            inferred_crop = "Vine Tomato"
        elif green_ratio > 0.32:
            inferred_crop = "Tender Okra"
        elif yellow_ratio > 0.35:
            inferred_crop = "Alphonso Mango"
        elif mean_r > mean_b * 1.12 and mean_sat < 0.45:
            inferred_crop = "Red Onion"
        else:
            inferred_crop = "Red Onion"

    meta = lookup_crop_meta(inferred_crop)
    base_shelf = int(meta["base_shelf"])

    # Score 0..100
    score = 84.0 - (blemish_pct * 1.9) + min(12.0, mean_sat * 18.0) - min(12.0, sat_std * 18.0)
    if sharpness < 1.8:
        score -= 6.0
    score = max(35.0, min(97.0, score))

    if score >= 76.0 and blemish_pct < 8.5:
        grade = "Grade A"
        shelf_days = max(2, base_shelf)
        price_mult = 1.14
        routing = "Direct B2B HoReCa / Pune-Mumbai Hub (high visual uniformity)"
    elif score >= 58.0:
        grade = "Grade B"
        shelf_days = max(1, int(round(base_shelf * 0.7)))
        price_mult = 1.0
        routing = "Shared-Route Kirana / Mandi Arbitrage (dispatch within 24–36h)"
    else:
        grade = "Grade C"
        shelf_days = max(1, int(round(base_shelf * 0.4)))
        price_mult = 0.82
        routing = "Local same-day processing / rapid clearance lot"

    rec_price = round(min(meta["retail_kg"] * 0.78, meta["mandi_kg"] * 1.25) * price_mult, 1)
    confidence = round(min(0.95, 0.58 + (score / 280.0)), 2)
    if sharpness < 1.3 or float(np.mean(fg_v)) < 0.14:
        confidence = min(confidence, 0.64)

    retake_recommended = confidence < 0.72
    retake_reason = (
        "Low sharpness or dark lighting — retake photo of crate in clear daylight for reliable grading."
        if retake_recommended
        else ""
    )

    notes = (
        f"Local CV fallback scan: {blemish_pct:.1f}% rot/blemish signal, {mean_sat * 100:.0f}% vibrancy, "
        f"sharpness {sharpness:.1f}. Estimated {shelf_days}-day transit window."
    )

    return {
        "detected_crop": inferred_crop.title(),
        "local_name": meta["local"],
        "category": meta["category"],
        "emoji": meta["emoji"],
        "quality_grade": grade,
        "visual_defects": "Minimal surface blemishes" if blemish_pct < 7.5 else f"Moderate dark/bruised area (~{blemish_pct:.1f}%)",
        "estimated_shelf_life_days": shelf_days,
        "recommended_price_per_kg": rec_price,
        "mandi_benchmark_per_kg": meta["retail_kg"],
        "routing_recommendation": routing,
        "ai_grade_notes": notes,
        "confidence": confidence,
        "retake_recommended": retake_recommended,
        "retake_reason": retake_reason,
        "estimated_ai_cost_inr": 0.0,
        "analysis_mode": "local-cv-fallback",
    }


async def analyze_crop_image(
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
    crop_hint: str = "",
    farmer_note: str = "",
) -> Dict[str, Any]:
    gemini_key = _clean_env("GEMINI_API_KEY")
    fallback_reason = "no_key" if not gemini_key else ""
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
                '  "confidence": number between 0 and 1,\n'
                '  "retake_recommended": boolean (true if blurry, dark, occluded, or confidence < 0.72),\n'
                '  "retake_reason": "empty string if good, otherwise short actionable instruction to retake"\n'
                "}"
            )
            errors = []
            for model_name in ("gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3-flash-preview", "gemini-1.5-flash"):
                try:
                    response = client.models.generate_content(
                        model=model_name,
                        contents=[
                            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                            prompt,
                        ],
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            temperature=0.2,
                        ),
                    )
                    raw_text = (response.text or "").strip()
                    if raw_text.startswith("```"):
                        raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.DOTALL).strip()
                    parsed = json.loads(raw_text)
                    if isinstance(parsed, list) and parsed:
                        parsed = parsed[0]
                    conf = float(parsed.get("confidence", 0.85))
                    parsed["confidence"] = round(max(0.0, min(1.0, conf)), 2)
                    parsed["retake_recommended"] = bool(parsed.get("retake_recommended")) or conf < 0.72
                    if parsed["retake_recommended"] and not parsed.get("retake_reason"):
                        parsed["retake_reason"] = "Low grading confidence (<72%) — retake photo in daylight."
                    parsed.setdefault("retake_reason", "")
                    parsed["estimated_ai_cost_inr"] = 0.02
                    parsed["analysis_mode"] = f"{model_name}-vision"
                    return parsed
                except Exception as model_exc:
                    errors.append(f"{model_name}=>{type(model_exc).__name__}:{str(model_exc)[:90]}")
            raise RuntimeError(" | ".join(errors))
        except Exception as exc:
            fallback_reason = str(exc)[:220]
            logger.warning(f"Gemini vision failed, falling back to local CV inspector: {exc}")

    res = _local_cv_inspect_image(image_bytes, crop_hint=crop_hint)
    if fallback_reason:
        res["fallback_reason"] = fallback_reason
    return res


async def transcribe_speech_sarvam(audio_file_path: str, language_hint: str = "unknown") -> Optional[str]:
    key = _clean_env("SARVAM_API_KEY")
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
    key = _clean_env("SARVAM_API_KEY")
    if not key or key == "your-sarvam-api-key" or not text.strip():
        return None

    url = "https://api.sarvam.ai/text-to-speech"
    headers = {"api-subscription-key": key, "Content-Type": "application/json"}
    for model_ver, speaker in (("bulbul:v2", "anushka"), ("bulbul:v3", "priya")):
        payload = {
            "inputs": [text[:450]],
            "target_language_code": LANG_BCP47.get(lang_code, "en-IN"),
            "speaker": speaker,
            "model": model_ver,
            "enable_preprocessing": True,
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code == 200:
                    audios = resp.json().get("audios") or []
                    if audios:
                        return f"data:audio/wav;base64,{audios[0]}"
                logger.warning(f"Sarvam TTS {model_ver} status={resp.status_code}: {resp.text[:120]}")
        except Exception as exc:
            logger.warning(f"Sarvam TTS error ({model_ver}): {exc}")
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
    gemini_key = _clean_env("GEMINI_API_KEY")
    intent_fallback_reason = ""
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
            errors = []
            for model_name in ("gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3-flash-preview", "gemini-1.5-flash"):
                try:
                    resp = client.models.generate_content(
                        model=model_name,
                        contents=prompt,
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            temperature=0.1,
                        ),
                    )
                    raw_text = (resp.text or "").strip()
                    if raw_text.startswith("```"):
                        raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.DOTALL).strip()
                    parsed = json.loads(raw_text)
                    parsed["ai_engine"] = model_name
                    return parsed
                except Exception as model_exc:
                    errors.append(f"{model_name}=>{type(model_exc).__name__}:{str(model_exc)[:90]}")
            raise RuntimeError(" | ".join(errors))
        except Exception as exc:
            intent_fallback_reason = str(exc)[:220]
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

    if any(w in text_lower for w in ["sell", "list", "harvest", "बेचना", "विक्री", "विकायचा", "वेच", "વેચ", "लिस्ट"]):
        intent = "sell_list"
    elif any(w in text_lower for w in ["pool", "pickup", "truck", "tempo", "route", "गाड़ी", "पिकअप", "वाहतूक"]):
        intent = "pool_logistics"
    elif any(w in text_lower for w in ["weather", "rain", "spoilage", "मौसम", "पाऊस", "पावस", "हवामान", "बारिश", "હવામાન"]):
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
        **({"fallback_reason": intent_fallback_reason} if intent_fallback_reason else {}),
    }
