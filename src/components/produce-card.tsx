import { Check, Clock, MapPin, ShieldCheck, Sprout } from "lucide-react";
import type { ProduceListing } from "@/lib/api";
import { useCart } from "@/lib/cart-context";

const gradeBadge: Record<string, string> = {
  "Grade A": "bg-emerald-100 text-emerald-800 border-emerald-200",
  "Grade B": "bg-amber-100 text-amber-800 border-amber-200",
  "Grade C": "bg-orange-100 text-orange-800 border-orange-200",
};

export function ProduceCard({ item }: { item: ProduceListing }) {
  const { items, addItem, setDrawerOpen } = useCart();
  const inCart = items.find((i) => i.listing.id === item.id);
  const benchmark = Math.max(item.mandi_benchmark_per_kg, item.price_per_kg);
  const saving = benchmark > 0 ? Math.round(((benchmark - item.price_per_kg) / benchmark) * 100) : 0;

  return (
    <article className="bento-tile flex flex-col p-5">
      {item.photo_data_url && (
        <img
          src={item.photo_data_url}
          alt={item.crop_name}
          className="mb-3 h-36 w-full rounded-2xl object-cover"
        />
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                gradeBadge[item.quality_grade] || gradeBadge["Grade A"]
              }`}
            >
              <ShieldCheck className="h-3 w-3" />
              {item.quality_grade}
            </span>
            {item.organic && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                Organic
              </span>
            )}
          </div>
          <h3 className="mt-2 truncate text-lg leading-tight font-medium">{item.crop_name}</h3>
          <p className="text-sm text-muted-foreground">{item.local_name}</p>
        </div>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent text-xl">
          {item.emoji}
        </span>
      </div>

      <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
        <p className="flex items-center gap-1.5">
          <Sprout className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">
            {item.farmer_name} · {item.quantity_kg} {item.unit} left
          </span>
        </p>
        <p className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">
            {item.village} · {item.harvested_label.toLowerCase()}
          </span>
        </p>
        <p className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">
            AI shelf life: {item.shelf_life_days}d · {Math.round(item.ai_confidence * 100)}% conf.
          </span>
        </p>
      </div>

      {item.ai_grade_notes && (
        <p className="mt-2.5 line-clamp-2 rounded-xl bg-secondary/50 px-3 py-2 text-xs text-secondary-foreground">
          {item.ai_grade_notes}
        </p>
      )}

      <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-4 mt-4">
        <div>
          <p className="font-display text-2xl">
            ₹{item.price_per_kg}
            <span className="ml-1 text-sm text-muted-foreground">/ {item.unit}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            <span className="line-through">₹{benchmark}</span> mandi chain
            {saving > 0 ? ` · save ${saving}%` : ""}
          </p>
        </div>
        <button
          onClick={() => {
            addItem(item, Math.min(5, item.quantity_kg));
            setDrawerOpen(true);
          }}
          className={
            "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors " +
            (inCart
              ? "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              : "bg-primary text-primary-foreground hover:bg-primary/90")
          }
        >
          {inCart ? (
            <>
              <Check className="h-3.5 w-3.5" />
              In Basket ({inCart.quantity})
            </>
          ) : (
            "Add"
          )}
        </button>
      </div>
    </article>
  );
}
