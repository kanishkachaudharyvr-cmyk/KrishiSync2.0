# KrishiSync 2.0 — Hackathon Submission, Proof & Pitch Playbook
**Challenge:** FirstCheq × E-Cell IIT Bombay — *Build It With AI* (Farming & Food Track + Best Idea for Bharat Special Award)

> **Integrity Rule:** Every user quote, waitlist count, conversation log, grade accuracy number, and pilot payout in your submission must come from **true, dated records**. Never invent numbers; a small verified number beats a large invented one.

---

## 0. The One-Line Pitch (Nashik Onion Wedge)

> **"Nashik onion farmers lose ₹[X from your calls] per quintal because they sell ungraded into blind mandi auctions. KrishiSync grades a lot from one photo, picks the best selling channel net of freight and rain spoilage, and pools the pickup truck."**

- Keep **Marketplace / Consumer Cart / QR Traceability** on a *"Phase 2 / Expansion"* slide during Round 1 & the 5-minute Final pitch.
- Keep the live demo tightly focused on the 3-step loop: **Photo → AI Grade → Net ₹/Quintal Arbitrage + Pooled Truck**.

---

## 1. Worked Example — "How AI Carries the Weight" (Grade A vs. Grade C)

Take out the AI grader + Open-Meteo weather spoilage risk, and the seller does not know which channel wins:
- **Sample Baseline (200 kg Nashik Red Onion, `apmc-sample-benchmark`):**
  - **If AI grades `Grade A`:** Recommended channel is **`KrishiSync Direct Basket`**, netting significantly higher ₹/quintal than APMC Mandi after removing the 7% commission/hamali and solo tempo freight (~₹3.8/kg) and selecting higher-tier direct buyers.
  - **If AI grades `Grade C` (or 72h rain spoilage risk is `HIGH`):** Direct Basket suffers rejection/spoilage losses, so the engine flips to **`KrishiSync Shared-Route B2B`** (rapid short-haul local clearance at ₹1.4/kg pooled freight).
- Once you set `GEMINI_API_KEY` and `DATA_GOV_IN_API_KEY`, re-run `python scripts/eval_ai_suite.py` to record **live Gemini + live Lasalgaon OGD numbers** in [`GRADER_EVAL.md`](GRADER_EVAL.md).

---

## 2. Proof Workbook (Target: 15+ Dated Conversations, Round-2 Check, Waitlist, 2–3 LOIs, ₹5k+ Pilot)

### Consent Script (Read Before Any Call or Recording)
> *"Namaste, I am [Name], a student/founder building a crop-grading and mandi-price tool for farmers. I am not selling anything today. With your permission, I want to take written notes (no audio/video unless you consent) to understand how you price and transport your harvest."*

### A. Before-Sprint User Discovery Log (Target: 8 Farmers, 4 Mandi Traders, 3 Buyers = 15+)

| # | Date | Initials / Name | Role & Location | Crop | Sold Where Today & Price Expected vs Received | % Spoilage / Delay Loss | Current Transport Cost (₹/bag or ₹/kg) | Quote in Their Words | Would Try Tool? |
|---|---|---|---|---|---|---|---|---|---|
| 1 | YYYY-MM-DD | | Farmer (Nashik/Lasalgaon) | Red Onion | | | | "" | Y / N |
| 2 | | | Farmer | | | | | "" | |
| 3 | | | Farmer | | | | | "" | |
| 4 | | | Farmer | | | | | "" | |
| 5 | | | Farmer | | | | | "" | |
| 6 | | | Farmer | | | | | "" | |
| 7 | | | Farmer | | | | | "" | |
| 8 | | | Farmer | | | | | "" | |
| 9 | | | Mandi Trader / Commission Agent | | | | | "" | |
| 10 | | | Mandi Trader / Commission Agent | | | | | "" | |
| 11 | | | Mandi Trader | | | | | "" | |
| 12 | | | Mandi Trader | | | | | "" | |
| 13 | | | Buyer (Kirana / Hotel / Processor) | | | | | "" | |
| 14 | | | Buyer (HoReCa / Mess) | | | | | "" | |
| 15 | | | Buyer / FPO Coordinator | | | | | "" | |

### B. Round-2 "Show & Tell" Validation (5 Farmers' Real Crop Photos)

| # | Date | Farmer Initials & Village | Real Crop Lot | Human/Trader Consensus Grade | KrishiSync AI Grade & Price Advice | Farmer Agreed? (Y/N + Reason) |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |

### C. One-Paragraph Buyer / FPO Letter of Intent (LOI) Template

> **Letter of Intent — KrishiSync Pilot**  
> Date: `[YYYY-MM-DD]`  
> From: `[Buyer / HoReCa Kitchen / Kirana / FPO Name, City, Phone/Email]`  
> To: KrishiSync Team  
>
> *"We procure approximately `[X] kg/week` of `[Red Onion / Vegetables]` and face quality sorting variance and freight inefficiencies when buying ungraded lots. Subject to photo-grade verification and timely morning delivery, `[Company/FPO Name]` intends to pilot purchasing `[X] kg` of AI-graded lots through KrishiSync at mutually agreed wholesale rates over the next `[30]` days."*  
> Signed: `__________________` (`[Name, Designation]`)

### D. First Live Pilot Transaction Record (Even 1 Lot / ₹5,000 Counts!)
- **Date:** `[YYYY-MM-DD]`
- **Seller (Farmer/FPO) & Location:** `[Initials, Village]`
- **Buyer:** `[Name, Segment]`
- **Quantity & Grade:** `[X] kg · Grade [A/B]`
- **Net Farmer Payout vs Local APMC Same-Day Rate:** `₹[X]` paid vs `₹[Y]` mandi net (`+₹[Z]` delta)
- **Order Code / UPI/Receipt Ref (redacted):** `[Ref]`

---

## 3. Seven-Slide Pitch Deck Blueprint (5–7 Slides per FirstCheq Rules)

1. **Slide 1 — The Costly Problem:** One real number from your farmer calls (`₹[X]/quintal` lost to blind grading + mandi fees + unpooled transport + rain rot) + one real verbatim farmer quote.
2. **Slide 2 — Target Customer (One Sharp Wedge):** Nashik/Lasalgaon Red Onion smallholder (3–10 acres) currently selling through a commission agent (`adhatiya`) with zero price/grade transparency before loading the tempo.
3. **Slide 3 — Solution & Why AI Carries the Weight Now:** 3-step mobile flow (`Snap Photo → Gemini 2.5 Flash Grade + Shelf-Life + Confidence Guardrail → Open-Meteo + AGMARKNET Net ₹/qtl Arbitrage → Pooled Truck`). State ablation result: removing Gemini drops accuracy / misclassifies field shadows.
4. **Slide 4 — Live Product & Eval Evidence:** Screenshot from `https://krishisync-v2.vercel.app` (on mobile), confusion matrix table from `GRADER_EVAL.md`, Grade A vs Grade C worked ₹/quintal difference, and Sarvam Hindi/Marathi voice recognition % from your 20-clip test.
5. **Slide 5 — True, Dated Proof:** `[N >= 15]` dated interviews (before & after), 5 Round-2 photo validations, `[M]` verified DB waitlist signups (screenshot of live counter with date), `[K]` signed buyer/FPO LOIs, and your first pilot order outcome (`₹[X]`).
6. **Slide 6 — Business Model & First 100 Customers:**
   - **Who pays:** Buyers (HoReCa, Messes, Kiranas) pay a transparent **5% platform & QC fee** + shared freight fee; farmers pay **₹0** listing fee. Optional Phase 2 paid grading API (`₹5–10/lot` for FPOs/aggregators).
   - **Per-order Unit Economics (example at ₹28/kg × 200 kg = ₹5,600 lot):**
     - Buyer pays: `₹5,600` produce + `₹280` (5% buyer fee) = `₹5,880`
     - Pooled freight cost (`₹1.9/kg` shared vs `₹3.8/kg` solo): borne in net logistics pricing (`₹380` shared vs `₹760` solo)
     - Direct AI cost: **~₹0.02/scan** (Gemini 2.5 Flash) + ~₹0.15 Sarvam STT/TTS (~<0.1% of GMV)
   - **First 100 Customers GTM:** Partner with 2 Nashik FPOs + WhatsApp-first photo onboarding (no app store friction) + 10 Pune/Mumbai hostel messes & mid-size restaurants on corridor routes.
   - **Honest Risks & How We Test Them:** Mandi price license (`data.gov.in` OGD verification), farmer trust in grades (confidence <72% retake prompt + override), rural internet dropoffs (low-KB compressed JPEG + offline video fallback), reliable 1-ton tempo partners.
7. **Slide 7 — The Ask, 6-Month Plan & Team:** Student team credentials (eligible for *Best Student Team* ₹25k + *Best Idea for Bharat* ₹25k), 6-month milestone path (100 lots/mo in Nashik → Pune–Mumbai corridor → seed round), and clear ask (`₹[X]` pre-seed / FirstCheq partner pilots).

---

## 4. Investor & Programme Shortlist Guide (10 Fits from FirstCheq)

Select **10 real entries directly from your FirstCheq dashboard list** (never invent firm names, cheque sizes, or theses) matching these filters:
- **Stage:** Pre-seed / Seed / Student Grant (`₹10L–₹2Cr`)
- **Geography:** India-first (Maharashtra / Pune / Mumbai / Bharat corridor)
- **Themes (pick 10 from FirstCheq list & verify current thesis + cheque size):**
  1. 3–4 AgriTech / Supply-Chain Pre-Seed Funds
  2. 2–3 Bharat / Vernacular AI & Rural Fintech Funds
  3. 2 Impact / Climate-Resilient Agriculture Funds
  4. 2 Government / Institutional Programmes (e.g., Startup India Seed Fund, NABARD / RKVY-RAFTAAR / state agri-incubators like SINE IIT Bombay)
- Write **1 specific line on why each fits**, plus 1 optional **not-sent cold email** draft to your #1 investor fit inside FirstCheq.

---

## 5. Final Round Prep (5-Min Pitch & Q&A Drill)

- **0:00–0:45:** Problem + real farmer quote + ₹/quintal loss number (`25 pts: The Case`)
- **0:45–2:30:** Live 90s demo on mobile data + 1-tap sample lot + real uploaded onion photo (`25 pts: Live Demo`)
- **2:30–3:30:** Dated Round-1 → Final sprint progress: interviews, waitlist count, LOIs, pilot (`20 pts: Progress`)
- **3:30–4:30:** Unit economics, GTM for first 100 customers, 6-month plan (`15 pts: Next 6 Months`)
- **4:30–5:00:** Ask + Team (`Student Team` + `Best Idea for Bharat`)

**Drill these 7 jury questions honestly (`"I don't know yet, here's how we measure it"` beats guessing):**
1. *"What if Gemini is wrong on a grade?"* → Show `<72% confidence retake prompt`, human grade override dropdown, and real confusion matrix in `GRADER_EVAL.md`.
2. *"Why would a farmer trust your price & grade?"* → Share Round-2 show-and-tell agreement rate + zero listing fee + farmer quote.
3. *"Where does price data come from and can you legally use it?"* → Cite `data.gov.in` AGMARKNET OGD Government Open Data License - India (`DATA_PROVENANCE.md`) and clearly distinguish Sample Benchmarks when OGD key is off.
4. *"How do you make money & what is CAC?"* → 5% buyer-side fee on order value + WhatsApp/FPO channel clustering to keep CAC low.
5. *"What is new since KrishiSync 1.0?"* → Multimodal photo grader + weather spoilage arbitrage + Haversine milk-run pooling + atomic checkout + real waitlist/OGD telemetry.
6. *"Why not just use eNAM or Agmarknet?"* → Agmarknet gives delayed mandi averages *after* the farmer pays tempo freight; KrishiSync grades *at the farm gate* before dispatch and pools transport.
7. *"What happens when internet is poor in the village?"* → Client-side image compression to <120 KB JPEG (`list-lot-dialog.tsx`), ~₹0.02 text-only JSON payloads, and pre-recorded demo backup on laptop at IIT Bombay.

---

## 6. Nine-Day Sprint Checklist: What We Already Shipped vs. What Only You Can Do

### Already Shipped in Code
- Single unified backend (`api/index.py` matching `vercel.json`); old `service/` archived in `archive/pilot_service/`
- Atomic conditional stock deduction (`409 Conflict` on oversell) + sanitized error handling + `MandiObservation` & `WaitlistEntry` Postgres tables
- `DATA_GOV_IN_API_KEY` / `DATA_GOV_API_KEY` AGMARKNET OGD integration + `Grade A vs Grade C` net ₹/quintal comparison + unit economics card
- Crop Grader `retake_recommended` (<72% confidence) guardrail + manual farmer grade override + `~₹0.02/call` cost disclosure
- Honest `Sample Lot` / `Sample APMC Benchmark (Offline)` / `AI & Data Disclosure` badges across Home, Market, Farmer Cockpit, and Footer
- Automated CI (`.github/workflows/verify.yml`), API test suite (`tests/test_api.py`), OGD sync (`scripts/sync_ogd.py`), and eval/ablation script (`scripts/eval_ai_suite.py`)

### Action Required By You (Founder Offline & Dashboard Tasks)
1. **Set Vercel Production Environment Variables** (Settings → Environment Variables in `krishisync-v2`, then redeploy):
   - `DATABASE_URL` (free Postgres URL from Neon or Supabase so lots, orders & waitlist survive redeploys)
   - `GEMINI_API_KEY` (Google AI Studio key so `/api/health` shows `gemini_vision_and_llm: true`)
   - `SARVAM_API_KEY` (Sarvam key for `saaras:v3` Hindi/Marathi STT & `bulbul:v2` TTS)
   - `DATA_GOV_IN_API_KEY` (free `data.gov.in` key for real Nashik/Lasalgaon AGMARKNET prices)
2. **Collect Field Data & Run Evals:**
   - Capture 100–200 real produce photos under `data/eval_photos/Grade_A|B|C/` and run `GEMINI_API_KEY=... python scripts/eval_ai_suite.py` to generate your real Gemini-vs-CV ablation table in `GRADER_EVAL.md`.
   - Sync real OGD mandi history via `DATA_GOV_IN_API_KEY=... python -m scripts.sync_ogd` and re-run `eval_ai_suite.py` for real `MAE` / `WAPE`.
   - Record 20 real Hindi/Marathi voice queries across 5 speakers and log verified accuracy.
3. **Complete Real Field Proof (15+ Calls, Waitlist, 2–3 LOIs, ₹5k Pilot):**
   - Call 8 farmers + 4 mandi traders + 3 buyers (log dated notes in Section 2 above), show the live site to 5 farmers for Round 2, drive 50+ real signups into the site's Pilot Waitlist form, get 2–3 signed LOIs, and close 1 real ₹5,000+ lot.
4. **FirstCheq Submission & Finale Prep:**
   - Update your 7-slide deck + 2-min demo video using real verified numbers, map 10 FirstCheq investors, attend FirstCheq office hours twice, test `https://krishisync-v2.vercel.app` on a mid-range Android phone over mobile data, and save offline video + screenshots before traveling to IIT Bombay (12–13 Dec).
