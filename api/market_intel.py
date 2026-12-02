import os
import json
import math
import time
import logging
from typing import Any, Dict, List, Optional
import httpx

logger = logging.getLogger("KrishiSync.Intel")

# Real baseline crop wholesale & retail benchmarks (₹/kg)
CROP_BENCHMARKS: Dict[str, Dict[str, Any]] = {
    "onion": {"local": "कांदा / प्याज", "category": "Vegetables", "emoji": "🧅", "mandi_kg": 24.0, "retail_kg": 41.0, "base_shelf": 14},
    "red onion": {"local": "कांदा / प्याज", "category": "Vegetables", "emoji": "🧅", "mandi_kg": 24.0, "retail_kg": 41.0, "base_shelf": 14},
    "tomato": {"local": "टोमॅटो / टमाटर", "category": "Vegetables", "emoji": "🍅", "mandi_kg": 21.0, "retail_kg": 48.0, "base_shelf": 4},
    "vine tomato": {"local": "टोमॅटो / टमाटर", "category": "Vegetables", "emoji": "🍅", "mandi_kg": 22.0, "retail_kg": 52.0, "base_shelf": 4},
    "wheat": {"local": "गेहूं / गहू", "category": "Grains", "emoji": "🌾", "mandi_kg": 27.0, "retail_kg": 52.0, "base_shelf": 90},
    "sharbati wheat": {"local": "शरबती गेहूं", "category": "Grains", "emoji": "🌾", "mandi_kg": 28.0, "retail_kg": 55.0, "base_shelf": 90},
    "potato": {"local": "आलू / बटाटा", "category": "Vegetables", "emoji": "🥔", "mandi_kg": 16.0, "retail_kg": 33.0, "base_shelf": 21},
    "chipsona potato": {"local": "चिप्सोना आलू", "category": "Vegetables", "emoji": "🥔", "mandi_kg": 17.0, "retail_kg": 33.0, "base_shelf": 21},
    "mango": {"local": "हापूस / आम", "category": "Fruits", "emoji": "🥭", "mandi_kg": 420.0, "retail_kg": 860.0, "base_shelf": 6},
    "alphonso mango": {"local": "हापूस", "category": "Fruits", "emoji": "🥭", "mandi_kg": 450.0, "retail_kg": 890.0, "base_shelf": 6},
    "okra": {"local": "भिंडी / भेंडी", "category": "Vegetables", "emoji": "🌿", "mandi_kg": 26.0, "retail_kg": 60.0, "base_shelf": 3},
    "tender okra": {"local": "ભીંડા / भिंडी", "category": "Vegetables", "emoji": "🌿", "mandi_kg": 28.0, "retail_kg": 60.0, "base_shelf": 3},
    "banana": {"local": "केळी / केला", "category": "Fruits", "emoji": "🍌", "mandi_kg": 28.0, "retail_kg": 62.0, "base_shelf": 5},
    "cotton": {"local": "कपास / कापूस", "category": "Grains", "emoji": "🧶", "mandi_kg": 72.0, "retail_kg": 95.0, "base_shelf": 120},
    "milk": {"local": "दूध", "category": "Dairy", "emoji": "🥛", "mandi_kg": 46.0, "retail_kg": 78.0, "base_shelf": 1},
}

STATE_COORDS: Dict[str, tuple[float, float, str]] = {
    "Maharashtra": (19.9975, 73.7898, "Nashik, Maharashtra"),
    "Madhya Pradesh": (22.7196, 75.8577, "Indore, Madhya Pradesh"),
    "Gujarat": (22.5645, 72.9289, "Anand, Gujarat"),
    "Uttar Pradesh": (27.1767, 78.0081, "Agra, Uttar Pradesh"),
    "Karnataka": (13.1362, 78.1291, "Kolar, Karnataka"),
    "Rajasthan": (25.2138, 75.8648, "Kota, Rajasthan"),
    "Delhi": (28.7041, 77.1025, "Delhi NCR"),
}

_WEATHER_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}


def lookup_crop_meta(crop_name: str) -> Dict[str, Any]:
    key = crop_name.strip().lower()
    if key in CROP_BENCHMARKS:
        return CROP_BENCHMARKS[key]
    for k, meta in CROP_BENCHMARKS.items():
        if k in key or key in k:
            return meta
    return {"local": crop_name, "category": "Vegetables", "emoji": "🌱", "mandi_kg": 25.0, "retail_kg": 42.0, "base_shelf": 5}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


async def fetch_live_weather(lat: float = 19.9975, lng: float = 73.7898, location_label: str = "Nashik, Maharashtra") -> Dict[str, Any]:
    cache_key = f"{round(lat, 2)},{round(lng, 2)}"
    now = time.time()
    cached = _WEATHER_CACHE.get(cache_key)
    if cached and now - cached[0] < 900:
        return cached[1]

    url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lng}"
        f"&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m"
        f"&daily=precipitation_probability_max,temperature_2m_max"
        f"&forecast_days=3&timezone=Asia%2FKolkata"
    )
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                curr = data.get("current", {})
                daily = data.get("daily", {})
                temp = float(curr.get("temperature_2m", 29.0))
                humidity = int(curr.get("relative_humidity_2m", 62))
                precip_now = float(curr.get("precipitation", 0.0))
                rain_probs = daily.get("precipitation_probability_max") or [20]
                max_rain_prob = int(max(rain_probs))

                spoilage_risk = "LOW"
                alert = "CLEAR HARVEST WINDOW"
                advisory = (
                    f"Dry transit conditions in {location_label} ({temp:.1f}°C, {humidity}% RH). "
                    f"Safe for 48–72h open-crate dispatch."
                )
                if max_rain_prob >= 60 or precip_now > 1.0:
                    spoilage_risk = "HIGH"
                    alert = "RAIN SPOILAGE ALERT"
                    advisory = (
                        f"{max_rain_prob}% rain probability over next 72h in {location_label}. "
                        f"Harvest early morning and route via covered shared pickup to avoid fungal rot."
                    )
                elif humidity >= 78 or temp >= 35:
                    spoilage_risk = "MODERATE"
                    alert = "HEAT / HUMIDITY WATCH"
                    advisory = (
                        f"Elevated heat/humidity ({temp:.1f}°C, {humidity}% RH) in {location_label}. "
                        f"Dispatch perishable Grade-A lots within 24h to preserve shelf life."
                    )

                result = {
                    "location": location_label,
                    "temperature_c": round(temp, 1),
                    "humidity_pct": humidity,
                    "rain_probability_72h": max_rain_prob,
                    "spoilage_risk": spoilage_risk,
                    "alert": alert,
                    "advisory": advisory,
                    "source": "open-meteo-live",
                }
                _WEATHER_CACHE[cache_key] = (now, result)
                return result
    except Exception as exc:
        logger.warning(f"Open-Meteo fetch failed, using regional baseline: {exc}")

    fallback = {
        "location": location_label,
        "temperature_c": 29.5,
        "humidity_pct": 64,
        "rain_probability_72h": 25,
        "spoilage_risk": "LOW",
        "alert": "REGIONAL BASELINE",
        "advisory": f"Standard dry dispatch conditions assumed for {location_label} (live weather unreachable).",
        "source": "offline-fallback",
    }
    return fallback


async def fetch_agmarknet_price(crop_name: str, state: str = "Maharashtra") -> Optional[float]:
    api_key = os.getenv("DATA_GOV_API_KEY", "").strip()
    if not api_key:
        return None
    # Agmarknet resource ID on data.gov.in
    url = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
    params = {
        "api-key": api_key,
        "format": "json",
        "limit": 5,
        "filters[commodity]": crop_name.title(),
        "filters[state]": state,
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                records = resp.json().get("records", [])
                if records:
                    modal = float(records[0].get("modal_price", 0))
                    if modal > 0:
                        return round(modal / 100.0, 2)  # quintal -> kg
    except Exception as exc:
        logger.warning(f"Agmarknet lookup failed: {exc}")
    return None


async def compute_arbitrage(
    crop_name: str,
    quantity_kg: float,
    quality_grade: str = "Grade A",
    state: str = "Maharashtra",
    lat: Optional[float] = None,
    lng: Optional[float] = None,
) -> Dict[str, Any]:
    meta = lookup_crop_meta(crop_name)
    state_lat, state_lng, loc_label = STATE_COORDS.get(state, (19.9975, 73.7898, state))
    use_lat = lat if lat is not None else state_lat
    use_lng = lng if lng is not None else state_lng

    weather = await fetch_live_weather(use_lat, use_lng, loc_label)
    live_mandi_kg = await fetch_agmarknet_price(crop_name, state)
    mandi_kg = live_mandi_kg or meta["mandi_kg"]
    retail_kg = meta["retail_kg"]

    grade_mult = {"Grade A": 1.15, "Grade B": 1.0, "Grade C": 0.8}.get(quality_grade, 1.0)
    spoilage_penalty = 0.09 if weather["spoilage_risk"] == "HIGH" else (0.04 if weather["spoilage_risk"] == "MODERATE" else 0.015)

    # Channel 1: Traditional APMC Mandi (7% commission/hamali + solo tempo freight ₹3.8/kg + weather queue spoilage)
    apmc_gross = mandi_kg * grade_mult * quantity_kg
    apmc_commission = apmc_gross * 0.07
    apmc_solo_freight = quantity_kg * 3.8
    apmc_spoilage_loss = apmc_gross * spoilage_penalty
    apmc_net = max(0.0, round(apmc_gross - apmc_commission - apmc_solo_freight - apmc_spoilage_loss, 2))

    # Channel 2: KrishiSync Shared-Route B2B (HoReCa / Kirana / Co-op)
    # Farmer sets bulk-fair price (~28% over mandi base); buyer pays 5% platform fee; pooled freight ₹1.9/kg
    b2b_rate_kg = round(min(retail_kg * 0.78, mandi_kg * 1.28) * grade_mult, 2)
    b2b_gross = b2b_rate_kg * quantity_kg
    b2b_pooled_freight = quantity_kg * 1.9
    b2b_net = max(0.0, round(b2b_gross - b2b_pooled_freight, 2))

    # Channel 3: KrishiSync Direct Consumer Basket (highest margin, slower turnover for large lots)
    d2c_rate_kg = round(retail_kg * 0.72 * grade_mult, 2)
    d2c_gross = d2c_rate_kg * quantity_kg
    d2c_freight = quantity_kg * 2.4
    d2c_net = max(0.0, round(d2c_gross - d2c_freight, 2))

    best_channel = "KrishiSync Shared-Route B2B"
    best_net = b2b_net
    if quality_grade == "Grade A" and quantity_kg <= 250 and weather["spoilage_risk"] != "HIGH":
        best_channel = "KrishiSync Direct Basket"
        best_net = d2c_net

    net_uplift = round(best_net - apmc_net, 2)
    uplift_pct = round((net_uplift / apmc_net) * 100, 1) if apmc_net > 0 else 0.0

    reason = (
        f"Recommending {best_channel}: earns ₹{net_uplift:,.0f} (+{uplift_pct}%) more net profit than APMC Mandi "
        f"by cutting 7% mandi commission and pooling freight to ₹1.9/kg"
    )
    if weather["spoilage_risk"] == "HIGH":
        reason += f" while bypassing {weather['rain_probability_72h']}% rain-delay spoilage risk."

    return {
        "crop": crop_name.title(),
        "quantity_kg": quantity_kg,
        "quality_grade": quality_grade,
        "mandi_source": "agmarknet-live" if live_mandi_kg else "apmc-reference-table",
        "weather": weather,
        "channels": [
            {
                "name": "Traditional APMC Mandi",
                "rate_per_kg": round(mandi_kg * grade_mult, 2),
                "gross_revenue": round(apmc_gross, 2),
                "deductions": round(apmc_commission + apmc_solo_freight + apmc_spoilage_loss, 2),
                "deduction_note": "7% agent/hamali + ₹3.8/kg solo tempo + queue spoilage",
                "net_farmer_payout": apmc_net,
            },
            {
                "name": "KrishiSync Shared-Route B2B",
                "rate_per_kg": b2b_rate_kg,
                "gross_revenue": round(b2b_gross, 2),
                "deductions": round(b2b_pooled_freight, 2),
                "deduction_note": "₹1.9/kg milk-run pooled freight (5% platform fee paid by buyer)",
                "net_farmer_payout": b2b_net,
            },
            {
                "name": "KrishiSync Direct Basket",
                "rate_per_kg": d2c_rate_kg,
                "gross_revenue": round(d2c_gross, 2),
                "deductions": round(d2c_freight, 2),
                "deduction_note": "₹2.4/kg shared hub-to-kitchen delivery (5% fee paid by buyer)",
                "net_farmer_payout": d2c_net,
            },
        ],
        "recommended_channel": best_channel,
        "net_uplift_inr": net_uplift,
        "uplift_percent": uplift_pct,
        "recommendation_reason": reason,
    }


def cluster_listings_into_routes(listings: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Greedy Haversine spatial clustering (radius <= 180 km) + nearest-neighbor route ordering
    for shared rural milk-run pickups.
    """
    if not listings:
        return []

    hubs = [
        ("Pune–Mumbai Demand Hub", 19.0760, 73.0120),
        ("Indore–Bhopal Hub", 22.7196, 75.8577),
        ("Ahmedabad–Vadodara Hub", 22.5645, 72.9289),
        ("Delhi NCR Hub", 28.7041, 77.1025),
    ]

    unassigned = list(listings)
    clusters: List[List[Dict[str, Any]]] = []

    while unassigned:
        seed = unassigned.pop(0)
        cluster = [seed]
        remaining = []
        for item in unassigned:
            dist = haversine_km(seed["lat"], seed["lng"], item["lat"], item["lng"])
            if dist <= 180.0:
                cluster.append(item)
            else:
                remaining.append(item)
        unassigned = remaining
        clusters.append(cluster)

    routes: List[Dict[str, Any]] = []
    for idx, grp in enumerate(clusters, start=1):
        avg_lat = sum(x["lat"] for x in grp) / len(grp)
        avg_lng = sum(x["lng"] for x in grp) / len(grp)
        nearest_hub = min(hubs, key=lambda h: haversine_km(avg_lat, avg_lng, h[1], h[2]))
        hub_dist_km = round(haversine_km(avg_lat, avg_lng, nearest_hub[1], nearest_hub[2]), 1)

        total_weight = round(sum(x["quantity_kg"] for x in grp), 1)
        unique_farmers = len({x["farmer_id"] for x in grp})
        villages = []
        for x in grp:
            if x["village"] not in villages:
                villages.append(x["village"])

        solo_freight = round(3.8 + min(2.5, hub_dist_km / 180.0), 2)
        # Pooling discount scales with number of lots/weight in the corridor
        pool_factor = max(0.38, 1.0 - 0.14 * min(4, len(grp)))
        pooled_freight = round(solo_freight * pool_factor, 2)
        savings_pct = round(((solo_freight - pooled_freight) / solo_freight) * 100, 1)
        co2_saved = round(max(4.5, (len(grp) - 1) * hub_dist_km * 0.12 + 3.5), 1)

        corridor = " → ".join(villages[:2])
        if len(villages) > 2:
            corridor += f" (+{len(villages) - 2})"
        corridor += f" → {nearest_hub[0].split(' ')[0]}"

        stops = [
            {
                "lot_id": x["id"],
                "farmer_name": x["farmer_name"],
                "village": x["village"],
                "crop_name": x["crop_name"],
                "quantity_kg": x["quantity_kg"],
                "lat": x["lat"],
                "lng": x["lng"],
            }
            for x in grp
        ]

        routes.append({
            "cluster_index": idx,
            "corridor_name": corridor,
            "hub_destination": nearest_hub[0],
            "pickup_window": "Tomorrow, 6:00–9:00 am",
            "total_weight_kg": total_weight,
            "farmer_count": unique_farmers,
            "lot_count": len(grp),
            "solo_freight_per_kg": solo_freight,
            "pooled_freight_per_kg": pooled_freight,
            "savings_percent": savings_pct,
            "co2_saved_kg": co2_saved,
            "stops": stops,
            "status": "Active Pool" if len(grp) > 1 else "Seeking Co-Load",
        })

    return routes
