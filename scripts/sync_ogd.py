"""
Sync real daily AGMARKNET / data.gov.in mandi observations (starting with Nashik/Lasalgaon Onion)
into KrishiSync's `mandi_observations` table with full source & timestamp provenance.

Usage:
    DATA_GOV_IN_API_KEY=your_key python -m scripts.sync_ogd
"""
import datetime
import json
import os
import sys
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
API_DIR = os.path.join(ROOT_DIR, "api")
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

from api.models import MandiObservation, SessionLocal, init_db  # noqa: E402

OGD_RESOURCE = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"


def sync_nashik_onions(api_key: str, state: str = "Maharashtra", commodity: str = "Onion") -> int:
    init_db()
    db = SessionLocal()
    inserted = 0
    retrieved_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
    try:
        for district in ("Nashik", "Nasik"):
            for offset in range(0, 1000, 100):
                qs = urlencode({
                    "api-key": api_key,
                    "format": "json",
                    "filters[state]": state,
                    "filters[district]": district,
                    "filters[commodity]": commodity,
                    "limit": 100,
                    "offset": offset,
                })
                try:
                    with urlopen(f"{OGD_RESOURCE}?{qs}", timeout=15) as resp:
                        payload = json.loads(resp.read(2_000_000).decode("utf-8"))
                except URLError as exc:
                    raise RuntimeError(f"OGD API error: {exc}") from None

                records = payload.get("records") or []
                for row in records:
                    low = float(row.get("min_price") or 0)
                    modal = float(row.get("modal_price") or 0)
                    high = float(row.get("max_price") or 0)
                    if not (0 < low <= modal <= high):
                        continue
                    arrival_raw = str(row.get("arrival_date") or "").strip()
                    try:
                        arrival_iso = datetime.datetime.strptime(arrival_raw, "%d/%m/%Y").date().isoformat()
                    except ValueError:
                        continue
                    market = str(row.get("market") or "").strip()
                    variety = str(row.get("variety") or "Other").strip()
                    grade = str(row.get("grade") or "FAQ").strip()
                    if not market:
                        continue

                    exists = (
                        db.query(MandiObservation)
                        .filter_by(
                            market=market,
                            crop=commodity,
                            variety=variety,
                            grade=grade,
                            arrival_date=arrival_iso,
                        )
                        .first()
                    )
                    if exists:
                        continue

                    obs = MandiObservation(
                        market=market,
                        district=district,
                        state=state,
                        crop=commodity,
                        variety=variety,
                        grade=grade,
                        arrival_date=arrival_iso,
                        min_inr_quintal=low,
                        modal_inr_quintal=modal,
                        max_inr_quintal=high,
                        modal_inr_kg=round(modal / 100.0, 2),
                        source=OGD_RESOURCE,
                        retrieved_at=retrieved_at,
                    )
                    db.add(obs)
                    inserted += 1
                db.commit()
                if len(records) < 100:
                    break
        return inserted
    finally:
        db.close()


if __name__ == "__main__":
    key = (os.getenv("DATA_GOV_IN_API_KEY") or os.getenv("DATA_GOV_API_KEY") or "").strip()
    if not key:
        print("ERROR: Set DATA_GOV_IN_API_KEY before syncing real OGD mandi records.")
        sys.exit(1)
    added = sync_nashik_onions(key)
    print(f"Synced {added} verified AGMARKNET OGD observation(s).")
