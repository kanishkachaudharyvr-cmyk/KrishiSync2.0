# KrishiSync 2.0 Architecture

The repository has **one** unified runtime architecture deployed on Vercel (`vercel.json`) and locally via Uvicorn:

```text
Browser (React + TanStack Router + React Query, built to dist/)
   │
   ├── /api/health                 ──► Capabilities, persistence mode, & AI model disclosure
   ├── /api/dashboard-data         ──► Listings (seeded flagged), orders, pooled routes, Open-Meteo weather, waitlist summary
   ├── /api/ai/grade-crop          ──► Gemini 2.5 Flash Vision (or Pillow+NumPy HSV fallback) + retake guardrail
   ├── /api/intelligence/arbitrage ──► AGMARKNET OGD (or sample benchmark) + Open-Meteo spoilage + Grade A/B/C comparison
   ├── /api/logistics/pool         ──► Haversine 180 km milk-run clustering
   ├── /api/marketplace/list|buy   ──► Listing publish + atomic conditional SQL stock reservation (409 on contention)
   ├── /api/voice | /api/query     ──► Sarvam STT/TTS + Gemini / multilingual NLP intent parser
   └── /api/waitlist               ──► DB-backed pilot waitlist signups (starts empty; never seeded)
```

- **Backend entrypoint:** [`api/index.py`](api/index.py) using [`api/models.py`](api/models.py), [`api/ai_engine.py`](api/ai_engine.py), and [`api/market_intel.py`](api/market_intel.py).
- **Database resolution:** Uses `DATABASE_URL` (PostgreSQL recommended in production via Neon/Supabase) and falls back cleanly to SQLite locally (`krishisync_v2.db`) or `/tmp/krishisync_v2.db` in Vercel serverless containers.
- **Note on archive:** An earlier PR (`archive/pilot_service/`) explored a separate `service.main` backend; it is archived and unused by `vercel.json`, frontend `src/`, and `.github/workflows/verify.yml`.
