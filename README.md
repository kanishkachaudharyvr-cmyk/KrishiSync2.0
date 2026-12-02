# KrishiSync 2.0

[![Verify KrishiSync 2.0](https://github.com/kanishkachaudharyvr-cmyk/KrishiSync2.0/actions/workflows/verify.yml/badge.svg)](https://github.com/kanishkachaudharyvr-cmyk/KrishiSync2.0/actions/workflows/verify.yml)

**One-line wedge:** Farmers lose net profit when they sell ungraded. KrishiSync 2.0 grades a crop lot from a smartphone photo, computes the best selling channel net of freight and live Open-Meteo rain spoilage, and pools village lots onto shared pickup corridors.

- **Canonical backend (`vercel.json`):** [`api/index.py`](api/index.py) (FastAPI + SQLAlchemy)
- **Frontend:** React + Vite + TanStack Router (`src/`)
- **Archived prototype:** Earlier PR #1 `service/` files are archived under [`archive/pilot_service/`](archive/pilot_service/) to keep one unified backend.

---

## Honest Runtime Status: Live vs. Fallback vs. Sample Data

| Capability | Live Mode (with env vars) | Fallback / Sample Behavior (when unconfigured) |
|---|---|---|
| **Crop Vision Grader** (`/api/ai/grade-crop`) | **Google Gemini 2.5 Flash Vision** (`GEMINI_API_KEY`) returning structured JSON, confidence score, retake warning (`< 0.72`), and ~₹0.02/call cost | Deterministic **Pillow + NumPy HSV CV inspector** (`local-cv-fallback`, ₹0.00 cost) |
| **Weather Spoilage Telemetry** | **Open-Meteo 72h Forecast API** (no key needed; live HTTP call) | Regional offline baseline (`offline-fallback`) |
| **Mandi Arbitrage Benchmarks** (`/api/intelligence/arbitrage`) | **data.gov.in AGMARKNET OGD API** (`DATA_GOV_IN_API_KEY` or `DATA_GOV_API_KEY`) | **Static APMC reference table** explicitly labeled **`Sample APMC Benchmark`** on screen |
| **Voice Co-Pilot** (`/api/voice`, `/api/query`) | **Sarvam AI** (`saaras:v3` STT + `bulbul:v2` TTS with `SARVAM_API_KEY`) + Gemini 2.5 Flash intent | **Browser Web Speech API** (`SpeechRecognition`) + deterministic EN/HI/MR/GU keyword/regex NLP (`multilingual-nlp`) |
| **Database Persistence** | **PostgreSQL** (`DATABASE_URL` — e.g. Neon or Supabase) | Ephemeral SQLite (`/tmp/krishisync_v2.db` on Vercel, `krishisync_v2.db` locally) |
| **Marketplace Seed Data & Waitlist** | User-created listings, orders, and waitlist signups persisted to DB | Pre-seeded demo lots/orders are explicitly tagged **`Sample Lot`** / **`Sample`**; waitlist starts at **0** real signups |

---

## What Is New Since KrishiSync 1.0

1. **Multimodal AI Vision Quality & Shelf-Life Grader:** Instant Grade A/B/C scoring, defect notes, confidence threshold (`retake_recommended` below 72%), manual farmer grade verification override, and per-scan AI cost visibility.
2. **Weather-Aware Grade Arbitrage ("Grade Changes the Money"):** Side-by-side Grade A vs Grade B vs Grade C net ₹/quintal calculation factoring 7% APMC commission, solo vs pooled freight, and Open-Meteo 72h rain spoilage risk.
3. **Haversine Milk-Run Route Pooling:** Groups nearby harvest lots within 180 km into shared pickup corridors (`POST /api/logistics/pool`).
4. **Atomic Stock Checkout & Pilot Waitlist:** Conditional SQL stock reservation (`409 Conflict` on concurrent depletion) and a DB-backed farmer/buyer waitlist (`/api/waitlist`).
5. **Reproducible AI Evaluation & OGD Sync CLI:** `scripts/sync_ogd.py` and `scripts/eval_ai_suite.py` (`GRADER_EVAL.md`).

---

## Disclosed AI Models & Data Sources

- **Google Gemini 2.5 Flash** (`google-genai`) — crop photo inspection and multilingual intent extraction
- **Sarvam AI** (`saaras:v3` STT, `bulbul:v2` TTS) — optional server-side Indian language speech pipeline
- **Browser Web Speech API** (`SpeechRecognition` / `speechSynthesis`) — zero-key browser fallback
- **Open-Meteo API** — live 72-hour temperature, humidity, and rain probability telemetry
- **data.gov.in AGMARKNET OGD Resource** (`9ef84268-d588-465a-a308-a864a43d0070`) — daily Indian mandi wholesale prices (under Government Open Data License - India)

---

## Local Development & Verification

```bash
# 1. Install frontend deps and build dist/
npm ci && npm run build

# 2. Configure optional PostgreSQL / Gemini / Sarvam / OGD keys
cp .env.example .env

# 3. Run API + built SPA
uvicorn api.index:app --reload --port 8000

# 4. Run tests and AI evaluation suite
python -m unittest -v tests.test_api
python scripts/eval_ai_suite.py
```
