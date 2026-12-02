# Implementation Status

## Current Architecture & Verification Scope

- **Single Canonical Stack:** `vercel.json` routes `/api/(.*)` to `api/index.py` and serves the built Vite SPA (`dist/`) from `src/`. The superseded PR #1 `service/` prototype is archived under `archive/pilot_service/`.
- **AI & External Services:**
  - **Open-Meteo weather telemetry** runs live without an API key (`open-meteo-live`), with explicit offline fallback if unreachable.
  - **Gemini 2.5 Flash Vision/Intent** and **Sarvam AI STT/TTS** activate automatically when `GEMINI_API_KEY` and `SARVAM_API_KEY` are set in environment variables; otherwise, local CV (`local-cv-fallback`), Browser Web Speech API, and rule-based NLP (`multilingual-nlp`) run cleanly with honest capability badges in `/api/health` and UI footers.
  - **AGMARKNET mandi lookup (`data.gov.in`)** activates when `DATA_GOV_IN_API_KEY` (or `DATA_GOV_API_KEY`) is configured; when unset, arbitrage clearly tags the fallback as **`Sample APMC Benchmark (Offline)`**.
- **Data Integrity & Concurrency:**
  - `POST /api/marketplace/buy` performs an atomic conditional SQL `UPDATE ... WHERE status = 'Active' AND quantity_kg >= qty` to prevent concurrent overselling (`HTTP 409 Conflict`).
  - Seeded starter lots and sample orders are tagged `is_sample: true` on the API and `Sample Lot` / `Sample` in the UI.
  - Pilot waitlist entries (`/api/waitlist`) start at `0` real signups.
- **Pending Production / Hackathon Field Steps:**
  1. Set `DATABASE_URL` (Neon/Supabase Postgres), `GEMINI_API_KEY`, `SARVAM_API_KEY`, and `DATA_GOV_IN_API_KEY` in Vercel environment variables.
  2. Collect 100–200 real farmer produce photos and run `scripts/eval_ai_suite.py` with `GEMINI_API_KEY` to populate full confusion-matrix & Gemini-vs-CV ablation numbers in `GRADER_EVAL.md`.
  3. Complete 15+ dated field interviews, 2–3 LOIs, and a verified pilot lot (tracked in `HACKATHON_PITCH_AND_PROOF.md`).
