import { useState, type ChangeEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Camera, Check, Loader2, Route, ScanLine, ShieldCheck, X } from "lucide-react";
import { useRole } from "@/lib/role-context";
import { createListingApi, gradeCropPhoto, type CropGradingResult } from "@/lib/api";
import { getCropImage } from "@/lib/crop-images";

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
    canvas.width = 360;
    canvas.height = 260;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#162920";
    ctx.fillRect(0, 0, 360, 260);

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
      drawFruit(105, 120, 52, "#b91c1c", "#ef4444");
      drawFruit(195, 145, 56, "#dc2626", "#f87171");
      drawFruit(265, 100, 48, "#991b1b", "#ef4444");
      ctx.fillStyle = "#10b981";
      ctx.fillRect(190, 82, 10, 14);
    } else {
      drawFruit(110, 130, 50, "#86198f", "#c026d3");
      drawFruit(200, 125, 54, "#701a75", "#a21caf");
      drawFruit(270, 145, 44, "#581c87", "#9333ea");
    }

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    canvas.toBlob((blob) => resolve({ dataUrl, blob: blob! }), "image/jpeg", 0.85);
  });
}

export function ListLotDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { farmer } = useRole();
  const queryClient = useQueryClient();

  const [crop, setCrop] = useState("Red Onion");
  const [qty, setQty] = useState("320");
  const [price, setPrice] = useState("28");
  const [grade, setGrade] = useState("Grade A");
  const [organic, setOrganic] = useState(false);
  const [note, setNote] = useState("");
  const [presetActive, setPresetActive] = useState<"tomato" | "onion" | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [grading, setGrading] = useState<CropGradingResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [doneMsg, setDoneMsg] = useState("");

  if (!open) return null;

  const stepTwo = Boolean(grading || doneMsg);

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
      setGrade(g.quality_grade || "Grade A");
      if (!crop.trim() || hint) setCrop(g.detected_crop);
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
    setPresetActive(null);
    try {
      const { dataUrl, blob } = await compressImageToDataUrl(file);
      await runAiGrader(blob, dataUrl, crop);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read image");
    }
  }

  async function handleSample(kind: "tomato" | "onion") {
    setPresetActive(kind);
    const hint = kind === "tomato" ? "Vine Tomato" : "Red Onion";
    setCrop(hint);
    setQty(kind === "tomato" ? "200" : "320");
    const { dataUrl, blob } = await generateSampleProduceBlob(kind);
    await runAiGrader(blob, dataUrl, hint);
  }

  async function handlePublish() {
    const numQty = Number(qty);
    const numPrice = Number(price);
    if (!crop.trim() || !Number.isFinite(numQty) || numQty <= 0 || !Number.isFinite(numPrice) || numPrice <= 0) {
      setError("Enter a valid crop name, quantity (kg), and farm-gate price (₹/kg).");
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
        quality_grade: grade || grading?.quality_grade || "Grade A",
        shelf_life_days: grading?.estimated_shelf_life_days || 5,
        ai_confidence: grading?.confidence || 0.88,
        ai_grade_notes: grading?.ai_grade_notes || note || "Farmer verified harvest batch",
        analysis_mode: grading?.analysis_mode || "manual",
        photo_data_url: photoDataUrl,
        organic,
      });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      setDoneMsg(
        `Lot #${(res as { listing_id: number }).listing_id} published to Live Market and assigned to a pooled pickup corridor.`,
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
    setPresetActive(null);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-command-panel/45 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-[840px] overflow-y-auto rounded-xl border border-outline-variant bg-surface-container p-6 shadow-2xl"
      >
        {/* Header + 2-Step Stepper */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-DEFAULT bg-primary-container text-on-primary-container">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-title text-lg font-bold text-on-surface">
                AI Vision Quality &amp; Price Grader
              </h2>
              <p className="font-label text-xs text-on-surface-variant">
                {farmer.name} · {farmer.village} · Instant APMC arbitrage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1 rounded-full border border-outline-variant bg-surface-container-low p-1 sm:inline-flex">
              <span
                className={
                  "rounded-full px-3 py-1 font-label text-[11px] font-semibold " +
                  (!stepTwo
                    ? "bg-command-panel text-on-command-panel"
                    : "text-on-surface-variant")
                }
              >
                1. Snap &amp; Inspect
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-on-surface-variant" />
              <span
                className={
                  "rounded-full px-3 py-1 font-label text-[11px] font-semibold " +
                  (stepTwo ? "bg-primary text-on-primary" : "text-on-surface-variant")
                }
              >
                2. Verify &amp; Publish
              </span>
            </div>

            <button
              type="button"
              onClick={resetAndClose}
              aria-label="Close modal"
              className="grid h-9 w-9 place-items-center rounded-full border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {doneMsg ? (
          <div className="mt-6 rounded-lg border border-primary bg-command-panel p-6 text-on-command-panel">
            <p className="flex items-center gap-2 font-title text-lg font-bold text-primary">
              <Check className="h-5 w-5" />
              Published &amp; Assigned to Milk-Run
            </p>
            <p className="mt-2 text-sm text-on-command-surface/90">{doneMsg}</p>
            <button
              type="button"
              onClick={resetAndClose}
              className="mt-5 rounded-full bg-primary px-6 py-2.5 font-label text-sm font-bold text-on-primary"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Left Column: Dark Scan Preview + Corner Scan Brackets + Demo Presets */}
            <div className="flex flex-col justify-between gap-3 md:col-span-6">
              <div className="relative rounded-lg border-2 border-dashed border-primary/60 bg-command-panel p-2">
                <div className="relative overflow-hidden rounded-md">
                  <img
                    src={getCropImage(crop, photoDataUrl)}
                    alt="Produce scan preview"
                    className="h-64 w-full object-cover"
                  />
                  {/* Corner Scan Brackets */}
                  <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 border-l-2 border-t-2 border-primary" />
                  <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 border-r-2 border-t-2 border-primary" />
                  <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 border-b-2 border-l-2 border-primary" />
                  <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 border-b-2 border-r-2 border-primary" />

                  {/* Live HUD Overlay Tags */}
                  <span className="absolute left-5 top-5 inline-flex items-center rounded-full bg-primary px-2.5 py-1 font-mono text-[11px] font-bold text-on-primary">
                    {analyzing ? "Scanning..." : grading ? grading.quality_grade : "Ready to Scan"}
                  </span>
                  {grading && (
                    <>
                      <span className="absolute right-5 top-5 inline-flex items-center rounded-full bg-command-panel/90 px-2.5 py-1 font-mono text-[11px] text-on-command-panel backdrop-blur-sm tabular-nums">
                        {Math.round(grading.confidence * 100)}% Conf.
                      </span>
                      <span className="absolute bottom-5 left-5 inline-flex items-center rounded-full bg-command-panel/90 px-2.5 py-1 font-mono text-[11px] text-primary-container backdrop-blur-sm">
                        {grading.visual_defects}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-DEFAULT border border-outline-variant bg-surface-container-low px-4 py-2.5 font-label text-xs font-semibold text-on-surface transition-colors hover:border-primary">
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <Camera className="h-4 w-4 text-primary" />
                )}
                <span>
                  {analyzing ? "Inspecting produce pixels..." : "Upload or Capture Produce Photo"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                  Quick Demo Presets:
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleSample("onion")}
                    className={
                      "rounded-full px-3.5 py-1.5 font-label text-[11px] font-semibold transition-colors " +
                      (presetActive === "onion"
                        ? "bg-command-panel text-on-command-panel"
                        : "border border-outline-variant bg-surface-container-low text-on-surface hover:border-primary")
                    }
                  >
                    Test Onion
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSample("tomato")}
                    className={
                      "rounded-full px-3.5 py-1.5 font-label text-[11px] font-semibold transition-colors " +
                      (presetActive === "tomato"
                        ? "bg-command-panel text-on-command-panel"
                        : "border border-outline-variant bg-surface-container-low text-on-surface hover:border-primary")
                    }
                  >
                    Test Tomato
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: AI Diagnostics + Inputs + CTA */}
            <div className="flex flex-col justify-between gap-3 md:col-span-6">
              {grading ? (
                <div className="flex flex-col gap-2.5 rounded-md border border-outline-variant bg-surface-container-low p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 font-mono text-xs font-bold text-on-primary">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {grading.quality_grade} · {Math.round(grading.confidence * 100)}% Conf.
                    </span>
                    <span className="inline-flex items-center rounded-full bg-secondary-container px-2.5 py-1 font-mono text-xs font-semibold text-on-secondary-container tabular-nums">
                      {grading.estimated_shelf_life_days}d Shelf Life
                    </span>
                  </div>

                  <div>
                    <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                      Suggested Farm-Gate Price ({grading.analysis_mode} · AI Cost: ₹
                      {(grading.estimated_ai_cost_inr ?? 0).toFixed(2)})
                    </span>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-bold text-emerald-deep tabular-nums">
                        ₹{grading.recommended_price_per_kg}/kg
                      </span>
                      <span className="font-mono text-xs text-on-surface-variant line-through tabular-nums">
                        vs ₹{grading.mandi_benchmark_per_kg} benchmark
                      </span>
                    </div>
                  </div>

                  {grading.retake_recommended && (
                    <div className="rounded-DEFAULT border border-amber-400/60 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                      <strong>Retake Recommended:</strong>{" "}
                      {grading.retake_reason ||
                        "Confidence below 72% — capture another photo in clear daylight or override grade below."}
                    </div>
                  )}

                  <p className="text-xs text-on-surface-variant">{grading.ai_grade_notes}</p>

                  <div className="flex items-center gap-1.5 border-t border-outline-variant pt-2 text-xs font-medium text-on-surface">
                    <Route className="h-4 w-4 shrink-0 text-emerald-deep" />
                    <span>{grading.routing_recommendation}</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-outline-variant bg-surface-container-low p-4 text-xs text-on-surface-variant">
                  Upload a produce photo or tap <strong>Test Tomato</strong> /{" "}
                  <strong>Test Onion</strong> to run multimodal grading, shelf-life estimation, and
                  suggested farm-gate pricing.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                  Crop / Produce
                  <input
                    value={crop}
                    onChange={(e) => setCrop(e.target.value)}
                    placeholder="e.g. Red Onion / Vine Tomato"
                    className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 text-sm font-normal text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                  Verified Grade (Override)
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 text-sm font-normal text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="Grade A">Grade A</option>
                    <option value="Grade B">Grade B</option>
                    <option value="Grade C">Grade C</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                  Quantity (kg)
                  <input
                    type="number"
                    min={1}
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 font-mono text-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                  Farm-Gate Price (₹/kg)
                  <input
                    type="number"
                    min={1}
                    step="0.5"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="34"
                    className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 font-mono text-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="col-span-2 flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                  Harvest Note (optional)
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Morning harvest, ventilated crates"
                    className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 text-sm font-normal text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="col-span-2 flex items-center gap-2 text-xs text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={organic}
                    onChange={(e) => setOrganic(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Chemical-free / Organic cultivation
                </label>
              </div>

              {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

              <button
                type="button"
                onClick={() => void handlePublish()}
                disabled={submitting || analyzing}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-label text-sm font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Publishing & Assigning Route..." : "Publish & Assign to Milk-Run"}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
