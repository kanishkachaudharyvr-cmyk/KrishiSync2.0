# 🌾 KrishiSync 2.0

AI-powered crop grading, live mandi & weather spoilage arbitrage, and shared rural milk-run logistics for Indian farmers and B2B/household buyers.

## What's New in 2.0 (Build It With AI Upgrade)
1. **Multimodal AI Crop Quality & Shelf-Life Grader (`/api/ai/grade-crop`):**
   - Uses **Google Gemini 2.5 Flash Vision** (`GEMINI_API_KEY`) with a deterministic **Pillow + NumPy CV inspector fallback** when no key is configured.
   - Outputs quality grade (`Grade A / B / C`), visual defect summary, estimated shelf-life days, recommended farm-gate ₹/kg, and routing advice.
2. **Live Weather + Spoilage-Aware Mandi Arbitrage (`/api/intelligence/arbitrage`):**
   - Pulls **live Open-Meteo weather forecasts** (plus optional **data.gov.in Agmarknet** rates) to compare net farmer profit across **Traditional APMC Mandi**, **KrishiSync Shared-Route B2B**, and **Direct Basket** after commission, freight, and rain spoilage risk.
3. **Shared Rural Milk-Run Route Pooling (`/api/logistics/pool`):**
   - Haversine spatial clustering groups nearby farmer lots within 180 km corridors into shared pickup runs, computing pooled vs. solo freight ₹/kg and CO₂ savings.
4. **Full-Stack DB & Transparent Unit Economics:**
   - Live React Query frontend connected to SQLAlchemy (`DATABASE_URL` PostgreSQL in production or local SQLite).
   - Working Farm Basket checkout (`POST /api/marketplace/buy`) with 100% direct farmer payout + transparent 5% buyer platform & pooled-freight fee, plus live order status updates (`PATCH /api/orders/{id}/status`).
5. **Multilingual Voice & Text Co-Pilot (`/api/voice`, `/api/query`):**
   - Supports **Sarvam AI** (`saaras:v3` STT + `bulbul:v2` TTS) and **Gemini 2.5 Flash** intent extraction with multilingual NLP & browser Web Speech synthesis fallback across English, Hindi, Marathi, and Gujarati.

## Local Development

```bash
# 1. Install frontend dependencies & build
npm install
npm run build

# 2. Configure optional AI / DB keys
cp .env.example .env

# 3. Run FastAPI backend (serves API + built dist/)
uvicorn api.index:app --reload --port 8000
```
