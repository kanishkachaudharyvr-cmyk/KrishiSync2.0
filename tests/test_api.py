import io
import os
import tempfile
import unittest
from PIL import Image, ImageDraw
from fastapi.testclient import TestClient

# Configure isolated DB before importing api.index unless TEST_POSTGRES_URL is active
os.environ.setdefault("KRISHISYNC_OFFLINE_WEATHER", "1")
if not os.getenv("TEST_POSTGRES_URL") and not os.getenv("DATABASE_URL"):
    _tmp_db = os.path.join(tempfile.gettempdir(), f"krishisync_test_{os.getpid()}.db")
    os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db}"

from api.index import app  # noqa: E402
from api.models import init_db  # noqa: E402


def _make_sample_jpeg(color: tuple[int, int, int], dark_blurry: bool = False) -> bytes:
    img = Image.new("RGB", (240, 200), (15, 15, 15) if dark_blurry else (24, 42, 32))
    draw = ImageDraw.Draw(img)
    if not dark_blurry:
        draw.ellipse((45, 35, 195, 165), fill=color)
        draw.ellipse((70, 55, 130, 115), fill=(min(255, color[0] + 45), min(255, color[1] + 25), min(255, color[2] + 25)))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


class KrishiSyncApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()
        cls.client = TestClient(app)

    def test_health_discloses_models_and_honesty(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertIn("model_disclosure", body)
        self.assertIn("data_honesty", body)
        self.assertIn("gemini_vision_and_llm", body["ai_capabilities"])

    def test_dashboard_labels_sample_data_and_zero_fake_waitlist(self):
        res = self.client.get("/api/dashboard-data")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["data_status"]["has_sample_fixtures"])
        self.assertGreaterEqual(body["data_status"]["sample_lots_count"], 1)
        self.assertTrue(all("is_sample" in item for item in body["marketplace_listings"]))

    def test_crop_grader_and_retake_guardrail(self):
        clean_jpg = _make_sample_jpeg((195, 42, 42), dark_blurry=False)
        res = self.client.post(
            "/api/ai/grade-crop",
            files={"file": ("tomato.jpg", clean_jpg, "image/jpeg")},
            data={"crop_hint": "Vine Tomato"},
        )
        self.assertEqual(res.status_code, 200)
        grading = res.json()["grading"]
        self.assertIn(grading["quality_grade"], {"Grade A", "Grade B", "Grade C"})
        self.assertIn("retake_recommended", grading)
        self.assertIn("estimated_ai_cost_inr", grading)

        dark_jpg = _make_sample_jpeg((12, 12, 12), dark_blurry=True)
        res_dark = self.client.post(
            "/api/ai/grade-crop",
            files={"file": ("dark.jpg", dark_jpg, "image/jpeg")},
            data={"crop_hint": "Red Onion"},
        )
        self.assertEqual(res_dark.status_code, 200)
        dark_grading = res_dark.json()["grading"]
        self.assertTrue(dark_grading["retake_recommended"])
        self.assertLess(dark_grading["confidence"], 0.72)

    def test_arbitrage_grade_changes_net_payout(self):
        res = self.client.get(
            "/api/intelligence/arbitrage",
            params={"crop": "Red Onion", "quantity_kg": 200, "grade": "Grade A", "state": "Maharashtra"},
        )
        self.assertEqual(res.status_code, 200)
        arb = res.json()["arbitrage"]
        self.assertIn("grade_comparison", arb)
        self.assertIn("unit_economics", arb)
        grades = {row["grade"]: row for row in arb["grade_comparison"]}
        self.assertGreater(grades["Grade A"]["net_per_quintal_inr"], grades["Grade C"]["net_per_quintal_inr"])

    def test_atomic_checkout_prevents_oversell(self):
        list_res = self.client.post(
            "/api/marketplace/list",
            json={
                "crop_name": "Red Onion",
                "quantity_kg": 10.0,
                "price_per_kg": 28.0,
                "quality_grade": "Grade A",
            },
        )
        self.assertEqual(list_res.status_code, 200)
        lot_id = list_res.json()["listing_id"]

        buy_payload = {
            "buyer_name": "Test Buyer 1",
            "buyer_type": "Household",
            "delivery_address": "Nashik",
            "items": [{"listing_id": lot_id, "quantity_kg": 10.0}],
        }
        first = self.client.post("/api/marketplace/buy", json=buy_payload)
        self.assertEqual(first.status_code, 200)

        second = self.client.post("/api/marketplace/buy", json=buy_payload)
        self.assertEqual(second.status_code, 409)

    def test_waitlist_persists_real_entries_and_deduplicates(self):
        before = self.client.get("/api/waitlist").json()["total_signups"]
        res = self.client.post(
            "/api/waitlist",
            json={
                "full_name": "Sunil More",
                "village": "Lasalgaon, Nashik",
                "crop": "Red Onion",
                "whatsapp_phone": "9823011122",
                "role": "Farmer",
            },
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["total_signups"], before + 1)

        dup = self.client.post(
            "/api/waitlist",
            json={
                "full_name": "Sunil More",
                "village": "Lasalgaon, Nashik",
                "crop": "Red Onion",
                "whatsapp_phone": "9823011122",
                "role": "Farmer",
            },
        )
        self.assertEqual(dup.status_code, 200)
        self.assertEqual(dup.json()["status"], "already_registered")
        self.assertEqual(dup.json()["total_signups"], before + 1)

    def test_multilingual_query_routes(self):
        res = self.client.post("/api/query", json={"query": "tomato", "lang": "en"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["intent"], "buy_search")


if __name__ == "__main__":
    unittest.main()
