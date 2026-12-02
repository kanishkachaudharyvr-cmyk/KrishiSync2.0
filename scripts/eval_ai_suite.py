"""
Reproducible AI Evaluation & Ablation Suite for KrishiSync 2.0:
1. Crop Grader Ablation: Local Pillow/NumPy CV fallback vs Gemini 2.5 Flash Vision
2. Price Forecast Backtest (MAE / WAPE) on synced `mandi_observations`
3. Multilingual Intent Accuracy Check across sample Hindi / Marathi / Gujarati / English phrases
"""
import asyncio
import os
import sys
import time
from collections import Counter

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
API_DIR = os.path.join(ROOT_DIR, "api")
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

from api.ai_engine import _local_cv_inspect_image, analyze_crop_image, parse_multilingual_intent  # noqa: E402
from api.market_intel import compute_arbitrage  # noqa: E402
from api.models import MandiObservation, SessionLocal, init_db  # noqa: E402


BUNDLED_ASSET_GROUND_TRUTH = [
    ("red-onion.jpg", "Red Onion", "Grade A"),
    ("vine-tomato.jpg", "Vine Tomato", "Grade A"),
    ("alphonso-mango.jpg", "Alphonso Mango", "Grade A"),
    ("tender-okra.jpg", "Tender Okra", "Grade A"),
    ("sharbati-wheat.jpg", "Sharbati Wheat", "Grade A"),
    ("chipsona-potato.jpg", "Chipsona Potato", "Grade B"),
]

SAMPLE_VOICE_CASES = [
    ("मुझे 150 किलो टमाटर 32 रुपये किलो में बेचना है", "hi", "sell_list", "Tomato"),
    ("200 kg कांदा भाव तपासा", "mr", "arbitrage", "Onion"),
    ("Show fresh Nashik onions to buy", "en", "buy_search", "Onion"),
    ("पावसाचा अंदाज आणि मंडी दर सांगा", "mr", "weather", "Onion"),
    ("મારે 100 કિલો બટાકા વેચવા છે", "gu", "sell_list", "Potato"),
]


async def run_grader_eval():
    assets_dir = os.path.join(ROOT_DIR, "src", "assets", "crops")
    custom_dir = os.path.join(ROOT_DIR, "data", "eval_photos")

    dataset = []
    if os.path.isdir(custom_dir):
        for grade_dir in ("Grade_A", "Grade_B", "Grade_C"):
            full_sub = os.path.join(custom_dir, grade_dir)
            if not os.path.isdir(full_sub):
                continue
            label = grade_dir.replace("_", " ")
            for fname in sorted(os.listdir(full_sub)):
                if fname.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                    dataset.append((os.path.join(full_sub, fname), "", label))

    using_bundled = False
    if not dataset:
        using_bundled = True
        for fname, crop_hint, expected_grade in BUNDLED_ASSET_GROUND_TRUTH:
            fpath = os.path.join(assets_dir, fname)
            if os.path.exists(fpath):
                dataset.append((fpath, crop_hint, expected_grade))

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    local_correct = 0
    gemini_correct = 0
    confusion_local = Counter()
    local_ms = []
    gemini_ms = []

    print(f"Grader Dataset: {len(dataset)} images ({'bundled reference assets' if using_bundled else 'custom data/eval_photos'})")
    for path, hint, truth in dataset:
        with open(path, "rb") as f:
            raw = f.read()
        t0 = time.perf_counter()
        loc = _local_cv_inspect_image(raw, crop_hint=hint)
        local_ms.append((time.perf_counter() - t0) * 1000.0)
        if loc["quality_grade"] == truth:
            local_correct += 1
        confusion_local[(truth, loc["quality_grade"])] += 1

        gem_grade = "N/A (no GEMINI_API_KEY)"
        if gemini_key:
            t1 = time.perf_counter()
            gem = await analyze_crop_image(raw, "image/jpeg", crop_hint=hint)
            gemini_ms.append((time.perf_counter() - t1) * 1000.0)
            gem_grade = gem["quality_grade"]
            if gem_grade == truth:
                gemini_correct += 1

        print(
            f"  - {os.path.basename(path):20s} | Truth={truth} | "
            f"LocalCV={loc['quality_grade']} (conf={loc['confidence']}) | Gemini={gem_grade}"
        )

    n = max(1, len(dataset))
    print(f"Local CV Accuracy: {local_correct}/{n} ({local_correct/n*100:.1f}%) | Avg Latency: {sum(local_ms)/n:.1f}ms")
    if gemini_key:
        print(f"Gemini 2.5 Flash Accuracy: {gemini_correct}/{n} ({gemini_correct/n*100:.1f}%) | Avg Latency: {sum(gemini_ms)/n:.1f}ms | Est Cost: ~₹0.02/call")
    else:
        print("Gemini 2.5 Flash Ablation: skipped (set GEMINI_API_KEY to measure Gemini vs Local CV ablation).")
    print(f"Local Confusion Pairs: {dict(confusion_local)}")


async def run_grade_impact_example():
    arb_a = await compute_arbitrage("Red Onion", 200.0, "Grade A", "Maharashtra")
    arb_c = await compute_arbitrage("Red Onion", 200.0, "Grade C", "Maharashtra")
    print("\nWorked Grade-Drives-Money Example (200 kg Nashik Red Onion):")
    print(f"  - Grade A -> {arb_a['recommended_channel']} | Best Net: ₹{max(c['net_farmer_payout'] for c in arb_a['channels']):,.0f} | Source: {arb_a['mandi_source']}")
    print(f"  - Grade C -> {arb_c['recommended_channel']} | Best Net: ₹{max(c['net_farmer_payout'] for c in arb_c['channels']):,.0f} | Source: {arb_c['mandi_source']}")


async def run_voice_intent_eval():
    passed = 0
    for phrase, lang, exp_intent, _crop in SAMPLE_VOICE_CASES:
        res = await parse_multilingual_intent(phrase, "Ramesh Patil", "Maharashtra", lang)
        ok = res.get("intent") == exp_intent
        if ok:
            passed += 1
        print(f"  - [{lang}] intent={res.get('intent')} (expected {exp_intent}) -> {'PASS' if ok else 'DIFF'}")
    print(f"Multilingual NLP Intent Match (seeded script phrases): {passed}/{len(SAMPLE_VOICE_CASES)}")


def run_ogd_backtest():
    init_db()
    db = SessionLocal()
    try:
        rows = db.query(MandiObservation).order_by(MandiObservation.arrival_date.asc()).all()
        if len(rows) < 10:
            print(f"\nOGD Forecast Backtest: {len(rows)} real observations in DB (need >=10 synced rows via scripts/sync_ogd.py).")
            return
        # Simple 1-step naive benchmark vs 7-day rolling forecast MAE/WAPE
        series = [r.modal_inr_quintal for r in rows]
        errors_naive = [abs(series[i] - series[i - 1]) for i in range(7, len(series))]
        errors_ma7 = [abs(series[i] - sum(series[i - 7:i]) / 7.0) for i in range(7, len(series))]
        actual_sum = sum(series[7:])
        mae_naive = sum(errors_naive) / len(errors_naive)
        mae_ma7 = sum(errors_ma7) / len(errors_ma7)
        wape_ma7 = (sum(errors_ma7) / actual_sum) * 100.0 if actual_sum > 0 else 0.0
        print(f"\nOGD Backtest ({len(rows)} rows): Naive MAE=₹{mae_naive:.1f}/qtl | 7-day MA MAE=₹{mae_ma7:.1f}/qtl | WAPE={wape_ma7:.2f}%")
    finally:
        db.close()


async def main():
    await run_grader_eval()
    await run_grade_impact_example()
    print("\nVoice Intent Benchmark (text script; live audio accuracy requires Sarvam/field clips):")
    await run_voice_intent_eval()
    run_ogd_backtest()


if __name__ == "__main__":
    asyncio.run(main())
