import { useState, type ChangeEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Check, Loader2, ShieldCheck, Sparkles, X } from "lucide-react";
import { useRole } from "@/lib/role-context";
import { createListingApi, gradeCropPhoto, type CropGradingResult } from "@/lib/api";

function compressImageToDataUrl(file: File): Promise<{ dataUrl: string; blob: Blob }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 480;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (blob) resolve({ dataUrl, blob });
          else reject(new Error("Failed to encode JPEG"));
        },
        "image/jpeg",
        0.82,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Invalid image file"));
    };
    img.src = url;
  });
}

function generateSampleProduceBlob(kind: "tomato" | "onion"): Promise<{ dataUrl: string; blob: Blob }> {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#f2efe9";
    ctx.fillRect(0, 0, 320, 240);

    const drawFruit = (cx: number, cy: number, r: number, color: string, highlight: string) => {
      const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      grad.addColorStop(0, highlight);
      grad.addColorStop(1, color);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    };

    if (kind === "tomato") {
      drawFruit(95, 110, 48, "#b91c1c", "#ef4444");
      drawFruit(175, 130, 52, "#dc2626", "#f87171");
      drawFruit(235, 95, 44, "#991b1b", "#ef4444");
      ctx.fillStyle = "#15803d";
      ctx.fillRect(170, 74, 10, 14);
    } else {
      drawFruit(100, 120, 46, "#86198f", "#c026d3");
      drawFruit(185, 115, 50, "#701a75", "#a21caf");
      drawFruit(245, 135, 40, "#581c87", "#9333ea");
    }

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    canvas.toBlob((blob) => resolve({ dataUrl, blob: blob! }), "image/jpeg", 0.85);
  });
}

export function ListLotDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { farmer } = useRole();
  const queryClient = useQueryClient();

  const [crop, setCrop] = useState("");
  const [qty, setQty] = useState("120");
  const [price, setPrice] = useState("");
  const [organic, setOrganic] = useState(false);
  const [note, setNote] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [grading, setGrading] = useState<CropGradingResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [doneMsg, setDoneMsg] = useState("");

  if (!open) return null;

  const field =
    "mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30";

  async function runAiGrader(blob: Blob, dataUrl: string, hint: string) {
    setError("");
    setPhotoDataUrl(dataUrl);
    setAnalyzing(true);
    try {
      const fd = new FormData();
      fd.append("file", blob, "crop.jpg");
      fd.append("crop_hint", hint);
      fd.append("farmer_note", note);
      const res = await gradeCropPhoto(fd);
      const g = res.grading;
      setGrading(g);
      if (!crop.trim()) setCrop(g.detected_crop);
      setPrice(String(g.recommended_price_per_kg));
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI grading failed");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, blob } = await compressImageToDataUrl(file);
      await runAiGrader(blob, dataUrl, crop);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read image");
    }
  }

  async function handleSample(kind: "tomato" | "onion") {
    const hint = kind === "tomato" ? "Vine Tomato" : "Red Onion";
    setCrop(hint);
    const { dataUrl, blob } = await generateSampleProduceBlob(kind);
    await runAiGrader(blob, dataUrl, hint);
  }

  async function handlePublish() {
    const numQty = Number(qty);
    const numPrice = Number(price);
    if (!crop.trim() || !Number.isFinite(numQty) || numQty <= 0 || !Number.isFinite(numPrice) || numPrice <= 0) {
      setError("Enter a valid crop name, quantity (kg), and price (₹/kg).");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const res = await createListingApi(farmer.id, {
        crop_name: crop.trim(),
        local_name: grading?.local_name || "",
        category: grading?.category || "",
        quantity_kg: numQty,
        unit: "kg",
        price_per_kg: numPrice,
        mandi_benchmark_per_kg: grading?.mandi_benchmark_per_kg,
        quality_grade: grading?.quality_grade || "Grade A",
        shelf_life_days: grading?.estimated_shelf_life_days || 5,
        ai_confidence: grading?.confidence || 0.85,
        ai_grade_notes: grading?.ai_grade_notes || note || "Farmer verified harvest batch",
        analysis_mode: grading?.analysis_mode || "manual",
        photo_data_url: photoDataUrl,
        organic,
      });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      setDoneMsg(
        `Lot #${(res as { listing_id: number }).listing_id} published live to Market and assigned to a shared pickup corridor!`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish listing");
    } finally {
      setSubmitting(false);
    }
  }

  function resetAndClose() {
    setDoneMsg("");
    setError("");
    setGrading(null);
    setPhotoDataUrl("");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-foreground/35 p-4 backdrop-blur-sm sm:place-items-center">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl leading-tight">AI Crop Grading & Lot Listing</h2>
            <p className="text-sm text-muted-foreground">
              {farmer.name} · {farmer.village}
            </p>
          </div>
          <button
            onClick={resetAndClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {doneMsg ? (
          <div className="mt-6 rounded-2xl border border-primary/30 bg-accent p-5 text-foreground">
            <p className="flex items-center gap-2 font-medium text-primary">
              <Check className="h-5 w-5" />
              Published Live to Database
            </p>
            <p className="mt-2 text-sm text-muted-foreground">{doneMsg}</p>
            <button
              onClick={resetAndClose}
              className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Step 1: AI Vision Crop Grader */}
            <div className="rounded-2xl border border-dashed border-primary/40 bg-secondary/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Step 1 · AI Photo Quality & Shelf-Life Grader
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleSample("tomato")}
                    className="rounded-full border border-border bg-card px-2.5 py-1 text-xs hover:bg-secondary"
                  >
                    Demo: Tomato photo
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSample("onion")}
                    className="rounded-full border border-border bg-card px-2.5 py-1 text-xs hover:bg-secondary"
                  >
                    Demo: Onion photo
                  </button>
                </div>
              </div>

              <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary">
                <Camera className="h-4 w-4 text-primary" />
                <span>{analyzing ? "Running AI visual inspection..." : "Upload or capture produce photo"}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>

              {analyzing && (
                <div className="mt-3 flex items-center gap-2 text-xs text-primary">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Inspecting ripeness, surface blemishes, shelf-life window & fair price...
                </div>
              )}

              {grading && (
                <div className="mt-3 grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-[92px_1fr]">
                  {photoDataUrl && (
                    <img
                      src={photoDataUrl}
                      alt="Analyzed crop"
                      className="h-24 w-full rounded-lg object-cover sm:w-[92px]"
                    />
                  )}
                  <div className="text-xs space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {grading.quality_grade}
                      </span>
                      <span className="font-medium text-foreground">
                        Shelf life: {grading.estimated_shelf_life_days} days
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                        {grading.analysis_mode}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{grading.ai_grade_notes}</p>
                    <p className="font-medium text-primary">
                      AI Routing: {grading.routing_recommendation}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Lot Details */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm sm:col-span-2">
                Crop / Produce
                <input
                  className={field}
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  placeholder="e.g. Red Onion / Vine Tomato"
                />
              </label>
              <label className="text-sm">
                Quantity (kg)
                <input
                  type="number"
                  min={1}
                  className={field}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  placeholder="120"
                />
              </label>
              <label className="text-sm">
                Farm-Gate Price (₹ / kg)
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  className={field}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="28"
                />
              </label>
              <label className="text-sm sm:col-span-2">
                Harvest Note (optional)
                <input
                  className={field}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Morning harvest, packed in ventilated crates"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
                <input
                  type="checkbox"
                  checked={organic}
                  onChange={(e) => setOrganic(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Chemical-free / Organic cultivation
              </label>
            </div>

            {error && <p className="text-xs font-medium text-red-600">{error}</p>}

            <button
              type="button"
              onClick={() => void handlePublish()}
              disabled={submitting || analyzing}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Publishing & Assigning Route..." : "Publish AI-Verified Lot to Market"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
