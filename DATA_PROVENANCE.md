# Market and Farm Data Provenance

1. **Seeded Demo Fixtures (`analysis_mode == "seeded"`):**
   Pre-loaded showcase lots (6 crops) and 3 sample orders are synthetic reference fixtures created on empty DB initialization. They are tagged `is_sample: true` in `/api/dashboard-data` and badged **`Sample Lot`** / **`Sample`** in the UI. They are never presented as real traction.

2. **APMC Mandi Benchmarks (`api/market_intel.py`):**
   - When `DATA_GOV_IN_API_KEY` (or `DATA_GOV_API_KEY`) is configured, `fetch_agmarknet_price` queries official `data.gov.in` AGMARKNET OGD records (`resource/9ef84268-d588-465a-a308-a864a43d0070`, Government Open Data License - India) filtering Maharashtra / Nashik / Nasik markets, converts `modal_price` from INR/quintal to INR/kg, and tags outputs `mandi_source: "agmarknet-live"` alongside market name and arrival date.
   - To ingest historical daily series into `mandi_observations` for backtesting (`MAE` / `WAPE`), run:
     ```bash
     DATA_GOV_IN_API_KEY=<key> python -m scripts.sync_ogd
     ```
   - When no OGD key is set or the API is unreachable, `compute_arbitrage` falls back to static `CROP_BENCHMARKS` and tags outputs `mandi_source: "apmc-sample-benchmark"` (**`Sample APMC Benchmark (Offline)`** in UI).

3. **Weather Telemetry (`api/market_intel.py`):**
   Live 72-hour temperature, humidity, and precipitation probability are retrieved from Open-Meteo (`https://api.open-meteo.com/v1/forecast`, `source: "open-meteo-live"`). If offline, a regional dry-condition baseline (`source: "offline-fallback"`) is used and disclosed.

4. **Pilot Waitlist (`waitlist_entries`):**
   Starts strictly empty (`0` rows). Every entry stores user-submitted name, village, crop, deduplicated WhatsApp number, role, and UTC creation timestamp.
