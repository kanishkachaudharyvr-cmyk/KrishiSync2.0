import os
import sys
import uuid
import json
import shutil
import tempfile
import datetime
import logging
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import update
from dotenv import load_dotenv

# Ensure local imports in api/ work both locally and on Vercel
API_DIR = os.path.dirname(os.path.abspath(__file__))
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

load_dotenv()

from models import (
    D2COrder,
    DB_PERSISTENCE_MODE,
    Farmer,
    InventoryItem,
    MandiObservation,
    MandiOrder,
    MandiReference,
    MarketplaceListing,
    PooledRoute,
    SAMPLE_ORDER_CODES,
    SessionLocal,
    WaitlistEntry,
    init_db,
)
from market_intel import (
    STATE_COORDS,
    cluster_listings_into_routes,
    compute_arbitrage,
    fetch_live_weather,
    get_ogd_api_key,
    lookup_crop_meta,
)
from ai_engine import (
    _strip_data_url,
    analyze_crop_image,
    parse_multilingual_intent,
    synthesize_speech_sarvam,
    transcribe_speech_sarvam,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("KrishiSync")

app = FastAPI(
    title="KrishiSync 2.0 AI Supply-Chain Engine",
    description="Multimodal crop grading, live mandi & weather arbitrage, and milk-run route pooling.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup_event():
    init_db()
    _recompute_pooled_routes()


# --- Schemas ---

class LoginPayload(BaseModel):
    phone_number: str = Field(..., min_length=6)


class RegisterPayload(BaseModel):
    phone_number: str
    full_name: str
    village: str = "Nashik, MH"
    state: str = "Maharashtra"
    preferred_language: str = "en"
    land_size_acres: float = 4.0
    payout_upi: str = "farmer@upi"


class CreateListingPayload(BaseModel):
    crop_name: str
    local_name: Optional[str] = ""
    category: Optional[str] = ""
    quantity_kg: float = Field(..., gt=0)
    unit: str = "kg"
    price_per_kg: float = Field(..., gt=0)
    mandi_benchmark_per_kg: Optional[float] = None
    quality_grade: str = "Grade A"
    shelf_life_days: int = 5
    ai_confidence: float = 0.88
    ai_grade_notes: str = "AI verified harvest lot"
    analysis_mode: str = "manual"
    photo_data_url: str = ""
    organic: bool = False


class CartItemPayload(BaseModel):
    listing_id: int
    quantity_kg: float = Field(..., gt=0)


class BuyMarketplacePayload(BaseModel):
    buyer_name: str
    buyer_type: str = "Household"
    buyer_phone: str = ""
    delivery_address: str
    delivery_slot: str = "Morning (7–10 am)"
    items: Optional[List[CartItemPayload]] = None
    # Backward compatibility for single-item calls
    listing_id: Optional[int] = None
    quantity_kg: Optional[float] = None


class OrderStatusPayload(BaseModel):
    status: str


class GradeCropJsonPayload(BaseModel):
    image_data_url: str
    crop_hint: str = ""
    farmer_note: str = ""


class TextQueryPayload(BaseModel):
    query: str
    lang: str = "en"


class WaitlistPayload(BaseModel):
    full_name: str = Field(..., min_length=2)
    village: str = Field(..., min_length=2)
    crop: str = Field(default="Red Onion")
    whatsapp_phone: str = Field(..., min_length=8)
    role: str = Field(default="Farmer")


# --- Helpers ---

async def get_optional_farmer_id(x_farmer_id: Optional[str] = Header(None)) -> int:
    if not x_farmer_id:
        return 1
    try:
        return max(1, int(x_farmer_id))
    except ValueError:
        return 1


def _serialize_listing(l: MarketplaceListing) -> Dict[str, Any]:
    return {
        "id": l.id,
        "farmer_id": l.farmer_id,
        "farmer_name": l.farmer.full_name if l.farmer else "Local Farmer",
        "crop_name": l.crop_name,
        "local_name": l.local_name or l.crop_name,
        "category": l.category or "Vegetables",
        "emoji": l.emoji or "🌱",
        "quantity_kg": round(float(l.quantity_kg), 2),
        "unit": l.unit or "kg",
        "price_per_kg": round(float(l.price_per_kg), 2),
        "mandi_benchmark_per_kg": round(float(l.mandi_benchmark_per_kg or l.price_per_kg * 1.35), 2),
        "quality_grade": l.quality_grade or "Grade A",
        "shelf_life_days": int(l.shelf_life_days or 5),
        "ai_confidence": round(float(l.ai_confidence or 0.88), 2),
        "ai_grade_notes": l.ai_grade_notes or "",
        "analysis_mode": l.analysis_mode or "seeded",
        "is_sample": (l.analysis_mode or "seeded") == "seeded",
        "photo_data_url": l.photo_data_url or "",
        "village": l.village or (l.farmer.village if l.farmer else "India"),
        "lat": float(l.lat or 19.9975),
        "lng": float(l.lng or 73.7898),
        "harvested_label": l.harvested_label or "Today",
        "organic": bool(l.organic),
        "route_cluster_id": l.route_cluster_id,
        "status": l.status,
    }


def _recompute_pooled_routes() -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        active = db.query(MarketplaceListing).filter(MarketplaceListing.status == "Active").all()
        serialized = [_serialize_listing(l) for l in active]
        clusters = cluster_listings_into_routes(serialized)

        db.query(PooledRoute).delete()
        db.commit()

        saved_routes: List[Dict[str, Any]] = []
        for c in clusters:
            pr = PooledRoute(
                corridor_name=c["corridor_name"],
                hub_destination=c["hub_destination"],
                pickup_window=c["pickup_window"],
                total_weight_kg=c["total_weight_kg"],
                farmer_count=c["farmer_count"],
                lot_count=c["lot_count"],
                solo_freight_per_kg=c["solo_freight_per_kg"],
                pooled_freight_per_kg=c["pooled_freight_per_kg"],
                savings_percent=c["savings_percent"],
                co2_saved_kg=c["co2_saved_kg"],
                stops_json=json.dumps(c["stops"]),
                status=c["status"],
            )
            db.add(pr)
            db.commit()
            db.refresh(pr)

            lot_ids = [s["lot_id"] for s in c["stops"]]
            if lot_ids:
                db.query(MarketplaceListing).filter(MarketplaceListing.id.in_(lot_ids)).update(
                    {MarketplaceListing.route_cluster_id: pr.id},
                    synchronize_session=False,
                )
                db.commit()

            saved_routes.append({
                "id": pr.id,
                "corridor_name": pr.corridor_name,
                "hub_destination": pr.hub_destination,
                "pickup_window": pr.pickup_window,
                "total_weight_kg": pr.total_weight_kg,
                "farmer_count": pr.farmer_count,
                "lot_count": pr.lot_count,
                "solo_freight_per_kg": pr.solo_freight_per_kg,
                "pooled_freight_per_kg": pr.pooled_freight_per_kg,
                "savings_percent": pr.savings_percent,
                "co2_saved_kg": pr.co2_saved_kg,
                "stops": c["stops"],
                "status": pr.status,
            })
        return saved_routes
    except Exception as exc:
        db.rollback()
        logger.error(f"Route pooling error: {exc}")
        return []
    finally:
        db.close()


def _format_localized_reply(
    lang: str,
    intent: str,
    crop: str,
    qty: float,
    extra: Dict[str, Any],
) -> str:
    if intent == "sell_list":
        lid = extra.get("listing_id", "")
        rate = extra.get("price_per_kg", 30)
        if lang == "hi":
            return f"{qty:.0f} kg {crop} ₹{rate}/kg पर लाइव लिस्ट हो गया (Lot #{lid})। नजदीकी मिल्क-रन रूट में जुड़ गया।"
        if lang == "mr":
            return f"{qty:.0f} kg {crop} ₹{rate}/kg दराने मार्केटमध्ये लिस्ट झाले (Lot #{lid}). शेअर्ड पिकअप रूट तयार आहे."
        if lang == "gu":
            return f"{qty:.0f} kg {crop} ₹{rate}/kg ભાવે લાઇવ લિસ્ટ થઈ ગયું છે (Lot #{lid})."
        return f"Listed {qty:.0f} kg of {crop} at ₹{rate}/kg (Lot #{lid}) and assigned to the nearest shared pickup corridor."

    if intent == "arbitrage":
        best = extra.get("recommended_channel", "KrishiSync Shared-Route B2B")
        uplift = extra.get("net_uplift_inr", 0)
        pct = extra.get("uplift_percent", 0)
        if lang == "hi":
            return f"{qty:.0f} kg {crop} के लिए {best} सबसे बेहतर है — मंडी से ₹{uplift:,.0f} (+{pct}%) ज्यादा शुद्ध मुनाफा।"
        if lang == "mr":
            return f"{qty:.0f} kg {crop} साठी {best} सर्वोत्तम आहे — मंडीपेक्षा ₹{uplift:,.0f} (+{pct}%) जास्त निव्वळ नफा."
        if lang == "gu":
            return f"{qty:.0f} kg {crop} માટે {best} શ્રેષ્ઠ છે — મંડી કરતાં ₹{uplift:,.0f} (+{pct}%) વધુ નફો."
        return f"For {qty:.0f} kg of {crop}, {best} nets ₹{uplift:,.0f} (+{pct}%) more than traditional APMC mandi."

    if intent == "weather":
        temp = extra.get("temperature_c", 29)
        adv = extra.get("advisory", "")
        if lang == "hi":
            return f"मौसम अपडेट ({temp}°C): {adv}"
        if lang == "mr":
            return f"हवामान अपडेट ({temp}°C): {adv}"
        return f"Live weather ({temp}°C): {adv}"

    if intent == "pool_logistics":
        routes = extra.get("routes_count", 1)
        savings = extra.get("avg_savings_pct", 50)
        return f"Optimized {routes} shared rural pickup corridors, reducing per-kg freight cost by ~{savings}%."

    count = extra.get("match_count", 0)
    if lang == "hi":
        return f"{crop} के {count} ताज़ा किसान लॉट उपलब्ध हैं। आप सीधे कार्ट में जोड़ सकते हैं।"
    if lang == "mr":
        return f"{crop} चे {count} ताजे शेतकरी लॉट उपलब्ध आहेत. तुम्ही थेट बास्केटमध्ये जोडू शकता."
    if lang == "gu":
        return f"{crop} ના {count} તાજા ખેડૂત લોટ ઉપલબ્ધ છે."
    return f"Found {count} live farm-direct {crop} lot(s) ready for basket checkout."


# --- Endpoints ---

@app.get("/api/health")
async def health():
    gemini_live = bool(os.getenv("GEMINI_API_KEY", "").strip())
    sarvam_live = bool(os.getenv("SARVAM_API_KEY", "").strip())
    ogd_live = bool(get_ogd_api_key())
    return {
        "status": "ok",
        "version": "2.0.0",
        "persistence_mode": DB_PERSISTENCE_MODE,
        "ai_capabilities": {
            "gemini_vision_and_llm": gemini_live,
            "local_cv_vision_fallback": True,
            "sarvam_stt_and_tts": sarvam_live,
            "open_meteo_live_weather": True,
            "agmarknet_live_api": ogd_live,
        },
        "model_disclosure": {
            "vision_and_intent_llm": "Google Gemini 2.5 Flash (active)" if gemini_live else "Local Pillow+NumPy HSV CV & rule-based NLP fallback",
            "speech_stt_tts": "Sarvam AI saaras:v3 STT + bulbul:v2 TTS (active)" if sarvam_live else "Browser Web Speech API fallback (SpeechRecognition)",
            "weather_telemetry": "Open-Meteo Live 72h Forecast API",
            "mandi_prices": "data.gov.in AGMARKNET OGD API (live)" if ogd_live else "Static APMC reference benchmarks (sample data)",
            "estimated_ai_cost_per_grade_inr": 0.02 if gemini_live else 0.0,
        },
        "data_honesty": {
            "seeded_demo_data_present": True,
            "agmarknet_live": ogd_live,
            "persistent_postgres": DB_PERSISTENCE_MODE == "postgresql-persistent",
        },
    }


@app.post("/api/auth/login")
async def login(payload: LoginPayload):
    db = SessionLocal()
    try:
        farmer = db.query(Farmer).filter(Farmer.phone_number == payload.phone_number.strip()).first()
        if not farmer:
            return {"status": "registration_required", "user_exists": False}
        return {
            "status": "success",
            "user_exists": True,
            "profile": {
                "id": farmer.id,
                "phone_number": farmer.phone_number,
                "full_name": farmer.full_name,
                "village": farmer.village,
                "state": farmer.state,
                "preferred_language": farmer.preferred_language,
                "land_size_acres": farmer.land_size_acres,
                "payout_upi": farmer.payout_upi,
            },
        }
    finally:
        db.close()


@app.post("/api/auth/register")
async def register(payload: RegisterPayload):
    db = SessionLocal()
    try:
        existing = db.query(Farmer).filter(Farmer.phone_number == payload.phone_number.strip()).first()
        if existing:
            existing.full_name = payload.full_name.strip()
            existing.village = payload.village.strip()
            existing.state = payload.state.strip()
            existing.preferred_language = payload.preferred_language.strip()
            existing.land_size_acres = payload.land_size_acres
            existing.payout_upi = payload.payout_upi.strip()
            db.commit()
            db.refresh(existing)
            farmer = existing
        else:
            lat, lng, _ = STATE_COORDS.get(payload.state.strip(), (19.9975, 73.7898, payload.state))
            farmer = Farmer(
                phone_number=payload.phone_number.strip(),
                full_name=payload.full_name.strip(),
                village=payload.village.strip(),
                state=payload.state.strip(),
                lat=lat,
                lng=lng,
                preferred_language=payload.preferred_language.strip(),
                land_size_acres=payload.land_size_acres,
                payout_upi=payload.payout_upi.strip(),
            )
            db.add(farmer)
            db.commit()
            db.refresh(farmer)

        return {
            "status": "success",
            "profile": {
                "id": farmer.id,
                "phone_number": farmer.phone_number,
                "full_name": farmer.full_name,
                "village": farmer.village,
                "state": farmer.state,
                "preferred_language": farmer.preferred_language,
                "land_size_acres": farmer.land_size_acres,
                "payout_upi": farmer.payout_upi,
            },
        }
    finally:
        db.close()


@app.get("/api/dashboard-data")
async def get_dashboard_data(farmer_id: int = Depends(get_optional_farmer_id)):
    db = SessionLocal()
    try:
        farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first()
        if not farmer:
            farmer = db.query(Farmer).first()
        if not farmer:
            init_db()
            farmer = db.query(Farmer).first()

        listings = (
            db.query(MarketplaceListing)
            .filter(MarketplaceListing.status == "Active")
            .order_by(MarketplaceListing.id.desc())
            .all()
        )
        all_orders = db.query(D2COrder).order_by(D2COrder.id.desc()).all()
        farmer_orders = [o for o in all_orders if o.farmer_id == farmer.id]
        inventory = db.query(InventoryItem).filter(InventoryItem.farmer_id == farmer.id).all()
        mandi_refs = db.query(MandiReference).all()
        pooled_routes = db.query(PooledRoute).all()
        total_farmers = db.query(Farmer).count()
        waitlist_count = db.query(WaitlistEntry).count()
        latest_waitlist = db.query(WaitlistEntry).order_by(WaitlistEntry.id.desc()).first()
        obs_count = db.query(MandiObservation).count()

        weather = await fetch_live_weather(
            farmer.lat or 19.9975,
            farmer.lng or 73.7898,
            farmer.village or farmer.state,
        )

        # Compute metrics from DB and explicitly tag sample vs user-created rows
        farmer_direct_rev = round(sum(o.subtotal_farmer_payout for o in farmer_orders), 2)
        platform_gmv = round(sum(o.total_payment for o in all_orders), 2)
        platform_fee_total = round(sum(o.platform_logistics_fee for o in all_orders), 2)
        sample_lots_count = sum(1 for l in listings if (l.analysis_mode or "seeded") == "seeded")
        sample_orders_count = sum(1 for o in all_orders if o.order_code in SAMPLE_ORDER_CODES)

        avg_savings_vs_benchmark = 0.0
        if listings:
            pcts = [
                ((l.mandi_benchmark_per_kg - l.price_per_kg) / l.mandi_benchmark_per_kg) * 100.0
                for l in listings
                if l.mandi_benchmark_per_kg and l.mandi_benchmark_per_kg > 0
            ]
            avg_savings_vs_benchmark = round(sum(pcts) / len(pcts), 1) if pcts else 0.0

        avg_route_savings = 0.0
        if pooled_routes:
            avg_route_savings = round(
                sum(r.savings_percent for r in pooled_routes) / len(pooled_routes), 1
            )

        return {
            "status": "success",
            "active_farmer": {
                "id": farmer.id,
                "full_name": farmer.full_name,
                "village": farmer.village,
                "state": farmer.state,
                "preferred_language": farmer.preferred_language,
                "payout_upi": farmer.payout_upi,
            },
            "data_status": {
                "has_sample_fixtures": sample_lots_count > 0 or sample_orders_count > 0,
                "sample_lots_count": sample_lots_count,
                "sample_orders_count": sample_orders_count,
                "verified_orders_count": len(all_orders) - sample_orders_count,
                "agmarknet_live": bool(get_ogd_api_key()),
                "ogd_observations_count": obs_count,
                "persistence_mode": DB_PERSISTENCE_MODE,
            },
            "waitlist_summary": {
                "total_signups": waitlist_count,
                "latest_signup_at": latest_waitlist.created_at.isoformat() if latest_waitlist and latest_waitlist.created_at else None,
            },
            "platform_metrics": {
                "active_farmers": total_farmers,
                "active_lots": len(listings),
                "total_orders": len(all_orders),
                "platform_gmv_inr": platform_gmv,
                "platform_fee_revenue_inr": platform_fee_total,
                "avg_buyer_savings_pct": avg_savings_vs_benchmark,
                "avg_pooled_freight_savings_pct": avg_route_savings,
                "farmer_direct_revenue_inr": farmer_direct_rev,
                "farmer_orders_count": len(farmer_orders),
            },
            "marketplace_listings": [_serialize_listing(l) for l in listings],
            "recent_orders": [
                {
                    "id": o.id,
                    "order_code": o.order_code,
                    "listing_id": o.listing_id,
                    "crop_name": o.listing.crop_name if o.listing else "Produce",
                    "farmer_id": o.farmer_id,
                    "farmer_name": o.farmer.full_name if o.farmer else "Farmer",
                    "buyer_name": o.buyer_name,
                    "buyer_type": o.buyer_type,
                    "quantity_kg": o.quantity_kg,
                    "subtotal_farmer_payout": o.subtotal_farmer_payout,
                    "platform_logistics_fee": o.platform_logistics_fee,
                    "total_payment": o.total_payment,
                    "delivery_address": o.delivery_address,
                    "delivery_slot": o.delivery_slot,
                    "status": o.status,
                    "is_sample": o.order_code in SAMPLE_ORDER_CODES,
                    "order_date": o.order_date.isoformat() if o.order_date else "",
                }
                for o in all_orders[:20]
            ],
            "inventory": [
                {"id": i.id, "item_name": i.item_name, "quantity": i.quantity, "unit": i.unit}
                for i in inventory
            ],
            "market_references": [
                {
                    "id": m.id,
                    "mandi_name": m.mandi_name,
                    "city": m.city,
                    "state": m.state,
                    "base_price_quintal": m.base_price,
                }
                for m in mandi_refs
            ],
            "pooled_routes": [
                {
                    "id": r.id,
                    "corridor_name": r.corridor_name,
                    "hub_destination": r.hub_destination,
                    "pickup_window": r.pickup_window,
                    "total_weight_kg": r.total_weight_kg,
                    "farmer_count": r.farmer_count,
                    "lot_count": r.lot_count,
                    "solo_freight_per_kg": r.solo_freight_per_kg,
                    "pooled_freight_per_kg": r.pooled_freight_per_kg,
                    "savings_percent": r.savings_percent,
                    "co2_saved_kg": r.co2_saved_kg,
                    "stops": json.loads(r.stops_json or "[]"),
                    "status": r.status,
                }
                for r in pooled_routes
            ],
            "weather": weather,
        }
    finally:
        db.close()


@app.post("/api/ai/grade-crop")
async def grade_crop_endpoint(
    file: Optional[UploadFile] = File(None),
    crop_hint: str = Form(""),
    farmer_note: str = Form(""),
    image_data_url: str = Form(""),
):
    if file is not None:
        raw_bytes = await file.read()
        mime_type = file.content_type or "image/jpeg"
    elif image_data_url.strip():
        raw_bytes, mime_type = _strip_data_url(image_data_url.strip())
    else:
        raise HTTPException(status_code=400, detail="Provide an image file or image_data_url.")

    if len(raw_bytes) < 64:
        raise HTTPException(status_code=400, detail="Uploaded image is empty or invalid.")

    result = await analyze_crop_image(
        image_bytes=raw_bytes,
        mime_type=mime_type,
        crop_hint=crop_hint,
        farmer_note=farmer_note,
    )
    return {"status": "success", "grading": result}


@app.post("/api/ai/grade-crop-json")
async def grade_crop_json_endpoint(payload: GradeCropJsonPayload):
    raw_bytes, mime_type = _strip_data_url(payload.image_data_url.strip())
    result = await analyze_crop_image(
        image_bytes=raw_bytes,
        mime_type=mime_type,
        crop_hint=payload.crop_hint,
        farmer_note=payload.farmer_note,
    )
    return {"status": "success", "grading": result}


@app.get("/api/intelligence/arbitrage")
async def arbitrage_endpoint(
    crop: str = "Red Onion",
    quantity_kg: float = 200.0,
    grade: str = "Grade A",
    state: str = "Maharashtra",
):
    result = await compute_arbitrage(
        crop_name=crop,
        quantity_kg=max(1.0, quantity_kg),
        quality_grade=grade,
        state=state,
    )
    return {"status": "success", "arbitrage": result}


@app.get("/api/logistics/routes")
async def get_routes_endpoint():
    db = SessionLocal()
    try:
        routes = db.query(PooledRoute).all()
        if not routes:
            return {"status": "success", "routes": _recompute_pooled_routes()}
        return {
            "status": "success",
            "routes": [
                {
                    "id": r.id,
                    "corridor_name": r.corridor_name,
                    "hub_destination": r.hub_destination,
                    "pickup_window": r.pickup_window,
                    "total_weight_kg": r.total_weight_kg,
                    "farmer_count": r.farmer_count,
                    "lot_count": r.lot_count,
                    "solo_freight_per_kg": r.solo_freight_per_kg,
                    "pooled_freight_per_kg": r.pooled_freight_per_kg,
                    "savings_percent": r.savings_percent,
                    "co2_saved_kg": r.co2_saved_kg,
                    "stops": json.loads(r.stops_json or "[]"),
                    "status": r.status,
                }
                for r in routes
            ],
        }
    finally:
        db.close()


@app.post("/api/logistics/pool")
async def optimize_routes_endpoint():
    routes = _recompute_pooled_routes()
    return {"status": "success", "routes": routes}


@app.post("/api/marketplace/list")
async def create_listing(
    payload: CreateListingPayload,
    farmer_id: int = Depends(get_optional_farmer_id),
):
    db = SessionLocal()
    try:
        farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first() or db.query(Farmer).first()
        if not farmer:
            raise HTTPException(status_code=404, detail="Farmer account not found.")

        meta = lookup_crop_meta(payload.crop_name)
        new_lot = MarketplaceListing(
            farmer_id=farmer.id,
            crop_name=payload.crop_name.strip().title(),
            local_name=payload.local_name or meta["local"],
            category=payload.category or meta["category"],
            emoji=meta["emoji"],
            quantity_kg=payload.quantity_kg,
            unit=payload.unit or "kg",
            price_per_kg=payload.price_per_kg,
            mandi_benchmark_per_kg=payload.mandi_benchmark_per_kg or meta["retail_kg"],
            quality_grade=payload.quality_grade,
            shelf_life_days=payload.shelf_life_days,
            ai_confidence=payload.ai_confidence,
            ai_grade_notes=payload.ai_grade_notes,
            analysis_mode=payload.analysis_mode,
            photo_data_url=payload.photo_data_url[:240000] if payload.photo_data_url else "",
            village=farmer.village,
            lat=farmer.lat,
            lng=farmer.lng,
            harvested_label="Just harvested",
            organic=payload.organic,
            status="Active",
        )
        db.add(new_lot)
        db.commit()
        db.refresh(new_lot)
        listing_dict = _serialize_listing(new_lot)
    finally:
        db.close()

    routes = _recompute_pooled_routes()
    return {
        "status": "success",
        "listing_id": listing_dict["id"],
        "listing": listing_dict,
        "pooled_routes_count": len(routes),
    }


@app.post("/api/marketplace/buy")
async def buy_marketplace(payload: BuyMarketplacePayload):
    items: List[CartItemPayload] = []
    if payload.items and len(payload.items) > 0:
        items = payload.items
    elif payload.listing_id is not None and payload.quantity_kg is not None:
        items = [CartItemPayload(listing_id=payload.listing_id, quantity_kg=payload.quantity_kg)]
    else:
        raise HTTPException(status_code=400, detail="Cart is empty.")

    db = SessionLocal()
    created_orders: List[Dict[str, Any]] = []
    try:
        for idx, item in enumerate(items, start=1):
            stmt = (
                update(MarketplaceListing)
                .where(
                    MarketplaceListing.id == item.listing_id,
                    MarketplaceListing.status == "Active",
                    MarketplaceListing.quantity_kg >= item.quantity_kg,
                )
                .values(quantity_kg=MarketplaceListing.quantity_kg - item.quantity_kg)
            )
            result = db.execute(stmt)
            if result.rowcount == 0:
                listing = db.query(MarketplaceListing).filter(MarketplaceListing.id == item.listing_id).first()
                if not listing:
                    raise HTTPException(status_code=404, detail=f"Lot #{item.listing_id} not found.")
                if listing.status != "Active":
                    raise HTTPException(status_code=409, detail=f"{listing.crop_name} is sold out.")
                raise HTTPException(
                    status_code=409,
                    detail=f"Only {listing.quantity_kg} {listing.unit} left for {listing.crop_name}.",
                )

            listing = db.query(MarketplaceListing).filter(MarketplaceListing.id == item.listing_id).first()
            listing.quantity_kg = round(float(listing.quantity_kg), 2)
            if listing.quantity_kg <= 0.01:
                listing.quantity_kg = 0.0
                listing.status = "Sold Out"

            farmer_payout = round(listing.price_per_kg * item.quantity_kg, 2)
            platform_fee = round(farmer_payout * 0.05, 2)  # 5% transparent buyer fee
            total_paid = round(farmer_payout + platform_fee, 2)
            order_code = f"KS-{uuid.uuid4().hex[:4].upper()}"

            order = D2COrder(
                order_code=order_code,
                listing_id=listing.id,
                farmer_id=listing.farmer_id,
                buyer_name=payload.buyer_name.strip(),
                buyer_type=payload.buyer_type.strip(),
                buyer_phone=payload.buyer_phone.strip(),
                quantity_kg=item.quantity_kg,
                subtotal_farmer_payout=farmer_payout,
                platform_logistics_fee=platform_fee,
                total_payment=total_paid,
                delivery_address=payload.delivery_address.strip(),
                delivery_slot=payload.delivery_slot.strip(),
                status="Packing",
            )
            db.add(order)
            db.flush()
            created_orders.append({
                "id": order.id,
                "order_code": order.order_code,
                "crop_name": listing.crop_name,
                "quantity_kg": order.quantity_kg,
                "farmer_payout": farmer_payout,
                "platform_logistics_fee": platform_fee,
                "total_payment": total_paid,
            })

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        logger.error(f"Order checkout failed: {exc}")
        raise HTTPException(status_code=500, detail="Order processing failed. Please try again.")
    finally:
        db.close()

    _recompute_pooled_routes()
    total_charged = round(sum(o["total_payment"] for o in created_orders), 2)
    return {
        "status": "success",
        "orders": created_orders,
        "total_payment": total_charged,
        "message": f"Confirmed {len(created_orders)} farm-direct order(s) totaling ₹{total_charged:,.2f}.",
    }


@app.patch("/api/orders/{order_id}/status")
async def update_order_status(order_id: int, payload: OrderStatusPayload):
    allowed = {"Packing", "In Transit", "Delivered"}
    if payload.status not in allowed:
        raise HTTPException(status_code=400, detail=f"Status must be one of {sorted(allowed)}")

    db = SessionLocal()
    try:
        order = db.query(D2COrder).filter(D2COrder.id == order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found.")
        order.status = payload.status
        db.commit()
        return {"status": "success", "order_id": order.id, "new_status": order.status}
    finally:
        db.close()


@app.get("/api/waitlist")
async def get_waitlist():
    db = SessionLocal()
    try:
        total = db.query(WaitlistEntry).count()
        latest = db.query(WaitlistEntry).order_by(WaitlistEntry.id.desc()).first()
        return {
            "status": "success",
            "total_signups": total,
            "latest_signup_at": latest.created_at.isoformat() if latest and latest.created_at else None,
        }
    finally:
        db.close()


@app.post("/api/waitlist")
async def join_waitlist(payload: WaitlistPayload):
    clean_phone = "".join(ch for ch in payload.whatsapp_phone if ch.isdigit())
    if len(clean_phone) < 10:
        raise HTTPException(status_code=400, detail="Enter a valid 10-digit WhatsApp / mobile number.")

    db = SessionLocal()
    try:
        existing = db.query(WaitlistEntry).filter(WaitlistEntry.whatsapp_phone == clean_phone).first()
        if existing:
            total = db.query(WaitlistEntry).count()
            return {
                "status": "already_registered",
                "total_signups": total,
                "created_at": existing.created_at.isoformat() if existing.created_at else "",
                "message": "This WhatsApp number is already on the pilot waitlist.",
            }

        entry = WaitlistEntry(
            full_name=payload.full_name.strip(),
            village=payload.village.strip(),
            crop=payload.crop.strip() or "Red Onion",
            whatsapp_phone=clean_phone,
            role=payload.role.strip() or "Farmer",
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        total = db.query(WaitlistEntry).count()
        return {
            "status": "success",
            "id": entry.id,
            "total_signups": total,
            "created_at": entry.created_at.isoformat() if entry.created_at else "",
            "message": f"Added {entry.full_name} ({entry.village}) to the verified pilot waitlist.",
        }
    finally:
        db.close()


async def _handle_voice_or_text(
    transcript: str,
    reply_lang: str,
    farmer_id: int,
) -> Dict[str, Any]:
    should_recluster = False
    db = SessionLocal()
    try:
        farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first() or db.query(Farmer).first()
        parsed = await parse_multilingual_intent(
            query=transcript,
            farmer_name=farmer.full_name,
            state=farmer.state,
            reply_lang=reply_lang,
        )

        intent = parsed.get("intent", "buy_search")
        crop_name = parsed.get("crop_name", "Onion")
        search_keyword = parsed.get("search_keyword", "") or crop_name.split(" ")[-1]
        qty = float(parsed.get("quantity_kg") or 50.0)
        price = float(parsed.get("price_per_kg") or 0.0)
        meta = lookup_crop_meta(crop_name)

        action: Dict[str, Any] = {"type": "navigate", "to": "/market", "query": search_keyword}
        extra: Dict[str, Any] = {}
        matches: List[Dict[str, Any]] = []

        if intent == "sell_list":
            use_price = price if price > 0 else round(meta["retail_kg"] * 0.68, 1)
            new_lot = MarketplaceListing(
                farmer_id=farmer.id,
                crop_name=crop_name.title(),
                local_name=meta["local"],
                category=meta["category"],
                emoji=meta["emoji"],
                quantity_kg=qty,
                unit="kg",
                price_per_kg=use_price,
                mandi_benchmark_per_kg=meta["retail_kg"],
                quality_grade="Grade A",
                shelf_life_days=meta["base_shelf"],
                ai_confidence=0.89,
                ai_grade_notes="Created via multilingual voice assistant",
                analysis_mode=parsed.get("ai_engine", "voice"),
                village=farmer.village,
                lat=farmer.lat,
                lng=farmer.lng,
                harvested_label="Just harvested",
                status="Active",
            )
            db.add(new_lot)
            db.commit()
            db.refresh(new_lot)
            should_recluster = True
            extra = {"listing_id": new_lot.id, "price_per_kg": use_price}
            action = {"type": "sell", "to": "/farmer", "query": crop_name}
        elif intent == "arbitrage":
            arb = await compute_arbitrage(crop_name=crop_name, quantity_kg=qty, quality_grade="Grade A", state=farmer.state)
            extra = arb
            action = {"type": "arbitrage", "to": "/farmer", "query": crop_name, "arbitrage": arb}
        elif intent == "weather":
            w = await fetch_live_weather(farmer.lat, farmer.lng, farmer.village)
            extra = w
            action = {"type": "weather", "to": "/farmer", "weather": w}
        elif intent == "pool_logistics":
            db.close()
            routes = _recompute_pooled_routes()
            avg_sav = round(sum(r["savings_percent"] for r in routes) / len(routes), 1) if routes else 50.0
            extra = {"routes_count": len(routes), "avg_savings_pct": avg_sav}
            action = {"type": "navigate", "to": "/farmer"}
            db = SessionLocal()
        else:
            active = (
                db.query(MarketplaceListing)
                .filter(MarketplaceListing.status == "Active")
                .order_by(MarketplaceListing.id.desc())
                .all()
            )
            kw = search_keyword.lower()
            for l in active:
                haystack = f"{l.crop_name} {l.local_name} {l.category} {l.village} {l.farmer.full_name if l.farmer else ''}".lower()
                if not kw or kw in haystack:
                    matches.append(_serialize_listing(l))
            extra = {"match_count": len(matches)}
            action = {"type": "search", "to": "/market", "query": search_keyword}

        reply_text = parsed.get("reply") or _format_localized_reply(reply_lang, intent, crop_name, qty, extra)
        audio_b64 = await synthesize_speech_sarvam(reply_text, lang_code=reply_lang)

        return {
            "transcript": transcript,
            "intent": intent,
            "reply": reply_text,
            "reply_audio_base64": audio_b64,
            "ai_engine": parsed.get("ai_engine", "multilingual-nlp"),
            **({"fallback_reason": parsed["fallback_reason"]} if parsed.get("fallback_reason") else {}),
            "matches": matches,
            "action": action,
        }
    finally:
        db.close()
        if should_recluster:
            _recompute_pooled_routes()


@app.post("/api/query")
async def query_text(payload: TextQueryPayload, farmer_id: int = Depends(get_optional_farmer_id)):
    q = payload.query.strip()
    if not q:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")
    return await _handle_voice_or_text(q, payload.lang, farmer_id)


@app.post("/api/voice")
async def query_audio(
    file: Optional[UploadFile] = File(None),
    custom_text_prompt: Optional[str] = Form(None),
    lang: str = Form("en"),
    replyLanguage: str = Form("English"),
    farmer_id: int = Depends(get_optional_farmer_id),
):
    transcript = ""
    temp_file = None
    try:
        if custom_text_prompt and custom_text_prompt.strip():
            transcript = custom_text_prompt.strip()
        elif file is not None:
            temp_dir = tempfile.gettempdir()
            temp_file = os.path.join(temp_dir, f"ks_voice_{uuid.uuid4().hex}.wav")
            with open(temp_file, "wb") as buf:
                shutil.copyfileobj(file.file, buf)
            stt = await transcribe_speech_sarvam(temp_file, language_hint=lang)
            if not stt:
                return {
                    "error": "Sarvam STT key not configured on server. Type your command below or use browser speech recognition.",
                    "stt_unavailable": True,
                }
            transcript = stt
        else:
            raise HTTPException(status_code=400, detail="Provide audio file or custom_text_prompt.")

        lang_code = lang[:2].lower() if lang else "en"
        if "hindi" in replyLanguage.lower():
            lang_code = "hi"
        elif "marathi" in replyLanguage.lower():
            lang_code = "mr"
        elif "gujarati" in replyLanguage.lower():
            lang_code = "gu"

        return await _handle_voice_or_text(transcript, lang_code, farmer_id)
    finally:
        if temp_file and os.path.exists(temp_file):
            try:
                os.remove(temp_file)
            except Exception:
                pass


# Serve Vite dist/ locally when running uvicorn directly
DIST_DIR = os.path.abspath(os.path.join(API_DIR, "..", "dist"))
ASSETS_DIR = os.path.join(DIST_DIR, "assets")
if os.path.isdir(ASSETS_DIR):
    app.mount("/assets", StaticFiles(directory=ASSETS_DIR), name="assets")


@app.get("/")
@app.get("/market")
@app.get("/farmer")
@app.get("/settings")
async def serve_spa():
    index_file = os.path.join(DIST_DIR, "index.html")
    if os.path.exists(index_file):
        return FileResponse(index_file)
    return HTMLResponse(
        content="<h1>KrishiSync 2.0 API Running</h1><p>Run <code>npm run dev</code> or <code>npm run build</code> for the frontend.</p>",
        status_code=200,
    )
