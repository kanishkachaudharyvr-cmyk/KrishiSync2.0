import { Check, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import type { ProduceListing } from "@/lib/api";
import { useCart } from "@/lib/cart-context";
import { getCropImage } from "@/lib/crop-images";

export function ProduceCard({ item }: { item: ProduceListing }) {
  const { items, addItem, setDrawerOpen } = useCart();
  const inCart = items.find((i) => i.listing.id === item.id);
  const benchmark = Math.max(item.mandi_benchmark_per_kg, item.price_per_kg);
  const saving = benchmark > 0 ? Math.round(((benchmark - item.price_per_kg) / benchmark) * 100) : 0;
  const stockPct = Math.min(100, Math.max(15, Math.round((item.quantity_kg / Math.max(100, item.quantity_kg + 120)) * 100)));
  const imgSrc = getCropImage(item.crop_name, item.photo_data_url);

  return (
    <article className="ks-card flex h-full flex-col justify-between overflow-hidden rounded-lg">
      <div>
        {/* Image Header + Floating HUD Badges */}
        <div className="relative h-[148px] overflow-hidden bg-command-panel">
          <img
            src={imgSrc}
            alt={item.crop_name}
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-command-panel/45 via-transparent to-transparent" />
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-command-panel/90 px-2.5 py-1 font-mono text-[11px] font-semibold text-on-command-panel backdrop-blur-sm tabular-nums">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            {item.quality_grade} · {Math.round(item.ai_confidence * 100)}%
          </span>
          <span className="absolute right-2.5 top-2.5 inline-flex items-center rounded-full bg-primary px-2.5 py-1 font-mono text-[11px] font-semibold text-on-primary tabular-nums">
            {item.shelf_life_days}d Shelf Life
          </span>
          {(item.is_sample || item.analysis_mode === "seeded") && (
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center rounded-full border border-secondary/60 bg-command-panel/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-secondary">
              Sample Lot
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex flex-col gap-2.5 p-4">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="truncate font-title text-[17px] font-bold text-on-surface-container">
                {item.crop_name}
              </h3>
              <span className="shrink-0 font-body text-xs text-on-surface-variant">
                {item.local_name}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-on-surface-variant">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-deep" />
              <span className="truncate font-label text-[11px] font-medium">
                {item.village} · {item.harvested_label}
              </span>
            </div>
          </div>

          {/* Farmer + Stock Progress Bar */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-medium text-on-surface">{item.farmer_name}</span>
              <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-deep tabular-nums">
                {item.quantity_kg} {item.unit} left
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-low">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${stockPct}%` }}
              />
            </div>
          </div>

          {/* 1-Line AI Inspection Callout */}
          {item.ai_grade_notes && (
            <div className="flex items-center gap-1.5 rounded-sm bg-primary-container/55 px-2.5 py-1.5 text-on-primary-container">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-deep" />
              <span className="truncate font-label text-[11px] font-medium">
                {item.ai_grade_notes}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="flex items-center justify-between gap-2 border-t border-outline-variant px-4 py-3">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-lg font-bold text-on-surface tabular-nums">
            ₹{item.price_per_kg}/{item.unit}
          </span>
          <span className="font-mono text-xs text-on-surface-variant line-through tabular-nums">
            ₹{benchmark}
          </span>
          {saving > 0 && (
            <span className="hidden rounded-full bg-primary-container px-1.5 py-0.5 font-mono text-[10px] font-semibold text-on-primary-container sm:inline-block tabular-nums">
              -{saving}%
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            addItem(item, Math.min(5, item.quantity_kg));
            setDrawerOpen(true);
          }}
          className={
            "inline-flex items-center gap-1 rounded-DEFAULT px-3.5 py-1.5 font-label text-xs font-semibold transition-colors " +
            (inCart
              ? "bg-primary text-on-primary"
              : "bg-command-panel text-on-command-panel hover:bg-primary hover:text-on-primary")
          }
        >
          {inCart ? (
            <>
              <Check className="h-3.5 w-3.5" />
              In Basket ({inCart.quantity})
            </>
          ) : (
            "+ Add"
          )}
        </button>
      </footer>
    </article>
  );
}
