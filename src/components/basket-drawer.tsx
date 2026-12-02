import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Minus, Plus, ShoppingBasket, Trash2, X } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { useRole } from "@/lib/role-context";
import { checkoutBasketApi } from "@/lib/api";
import { getCropImage } from "@/lib/crop-images";

const BUYER_TYPES = [
  "Household",
  "Restaurant / HoReCa",
  "Kirana Store",
  "Hostel / Co-op",
] as const;

export function BasketDrawer() {
  const {
    items,
    drawerOpen,
    setDrawerOpen,
    updateQty,
    removeItem,
    clearCart,
    farmerSubtotal,
    platformFee,
    grandTotal,
    mandiRetailTotal,
  } = useCart();
  const { customer } = useRole();
  const queryClient = useQueryClient();

  const [buyerName, setBuyerName] = useState(customer.name);
  const [buyerType, setBuyerType] = useState<string>(customer.buyerType || "Household");
  const [buyerPhone, setBuyerPhone] = useState(customer.phone);
  const [address, setAddress] = useState(customer.address);
  const [slot, setSlot] = useState(customer.deliverySlot);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<string>("");

  useEffect(() => {
    setBuyerName(customer.name);
    setBuyerType(customer.buyerType || "Household");
    setBuyerPhone(customer.phone);
    setAddress(customer.address);
    setSlot(customer.deliverySlot);
  }, [customer]);

  useEffect(() => {
    if (items.length > 0 && receipt) {
      setReceipt("");
    }
  }, [items.length, receipt]);

  if (!drawerOpen) return null;

  const netSavings = Math.max(0, Number((mandiRetailTotal - grandTotal).toFixed(2)));
  const savingsPct =
    mandiRetailTotal > 0 ? Math.round((netSavings / mandiRetailTotal) * 100) : 0;

  async function handleCheckout() {
    if (items.length === 0) return;
    if (!buyerName.trim() || !address.trim()) {
      setError("Please enter buyer name and delivery address.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const res = await checkoutBasketApi({
        buyer_name: buyerName,
        buyer_type: buyerType,
        buyer_phone: buyerPhone,
        delivery_address: address,
        delivery_slot: slot,
        items: items.map((i) => ({ listing_id: i.listing.id, quantity_kg: i.quantity })),
      });
      setReceipt(res.message);
      clearCart();
      await queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-command-panel/35 backdrop-blur-sm">
      <aside className="drawer-shadow flex h-full w-full max-w-[440px] flex-col border-l border-outline-variant bg-surface-container">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-DEFAULT bg-primary-container text-on-primary-container">
              <ShoppingBasket className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-title text-lg font-bold text-on-surface">Direct Farm Basket</h2>
              <p className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                {items.length} lot(s) selected · Next-morning milk-run
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setReceipt("");
              setDrawerOpen(false);
            }}
            aria-label="Close basket"
            className="grid h-8 w-8 place-items-center rounded-full border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {receipt ? (
            <div className="rounded-lg border border-primary bg-command-panel p-5 text-on-command-panel">
              <div className="flex items-center gap-2 font-title text-base font-bold text-primary">
                <CheckCircle2 className="h-5 w-5" />
                Direct Order Confirmed
              </div>
              <p className="mt-2 text-sm text-on-command-surface/90">{receipt}</p>
              <p className="mt-2 font-mono text-xs text-primary-container">
                Inventory decremented &amp; pickup route synced in Farmer Cockpit.
              </p>
              <button
                type="button"
                onClick={() => {
                  setReceipt("");
                  setDrawerOpen(false);
                }}
                className="mt-4 w-full rounded-full bg-primary py-2.5 font-label text-sm font-semibold text-on-primary"
              >
                Continue Browsing
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-on-surface-variant">
              Your basket is empty. Add live AI-graded harvest lots to inspect farmer payout and
              shared-freight savings.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Cart Rows */}
              <ul className="space-y-2.5">
                {items.map(({ listing, quantity }) => (
                  <li
                    key={listing.id}
                    className="rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3 transition-colors hover:border-primary/50"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <img
                          src={getCropImage(listing.crop_name, listing.photo_data_url)}
                          alt={listing.crop_name}
                          className="h-11 w-11 shrink-0 rounded-sm object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-title text-sm font-bold text-on-surface">
                            {listing.crop_name}
                          </p>
                          <p className="truncate text-xs text-on-surface-variant">
                            {listing.farmer_name} · {listing.village}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(listing.id)}
                        aria-label="Remove item"
                        className="rounded-sm p-1 text-on-surface-variant hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateQty(listing.id, quantity - 1)}
                          className="grid h-7 w-7 place-items-center rounded-full border border-outline-variant bg-surface-container hover:border-primary"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[3.5rem] text-center font-mono text-xs font-semibold tabular-nums">
                          {quantity} {listing.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(listing.id, quantity + 5)}
                          className="grid h-7 w-7 place-items-center rounded-full border border-outline-variant bg-surface-container hover:border-primary"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                        ₹{(listing.price_per_kg * quantity).toFixed(0)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Dark #0B2419 Unit Economics Breakdown Card */}
              <div className="rounded-lg bg-command-panel p-4 text-on-command-panel">
                <p className="font-mono text-[11px] uppercase tracking-wider text-primary-container">
                  Unit Economics Breakdown
                </p>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-on-command-surface/80">100% Farmer Payout</span>
                    <span className="font-mono font-semibold tabular-nums">
                      ₹{farmerSubtotal.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-command-surface/80">
                      Shared Milk-Run &amp; Platform Fee (5%)
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      ₹{platformFee.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-on-command-surface/20 pt-2 text-sm font-bold">
                    <span>Total Payable</span>
                    <span className="font-mono text-primary tabular-nums">
                      ₹{grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
                {netSavings > 0 && (
                  <div className="mt-3 rounded-DEFAULT bg-primary/15 px-3 py-2 font-mono text-xs font-semibold text-primary tabular-nums">
                    You save ₹{netSavings.toFixed(0)} ({savingsPct}%) vs APMC retail chain
                  </div>
                )}
              </div>

              {/* Buyer Type Segmented Pills + Form */}
              <div className="space-y-3">
                <div>
                  <span className="font-label text-xs font-semibold text-on-surface-variant">
                    Buyer Segment
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {BUYER_TYPES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setBuyerType(t)}
                        className={
                          "rounded-DEFAULT border px-2.5 py-1.5 text-left font-label text-xs font-semibold transition-colors " +
                          (buyerType === t
                            ? "border-primary bg-command-panel text-on-command-panel"
                            : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-primary")
                        }
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block font-label text-xs font-semibold text-on-surface-variant">
                  Buyer / Business Name
                  <input
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="mt-1 w-full rounded-DEFAULT border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    placeholder="e.g. SpiceRoute Kitchen"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block font-label text-xs font-semibold text-on-surface-variant">
                    Phone
                    <input
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="mt-1 w-full rounded-DEFAULT border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>
                  <label className="block font-label text-xs font-semibold text-on-surface-variant">
                    Delivery Slot
                    <select
                      value={slot}
                      onChange={(e) => setSlot(e.target.value)}
                      className="mt-1 w-full rounded-DEFAULT border border-outline-variant bg-surface-container-low px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    >
                      <option>Morning (7–10 am)</option>
                      <option>Afternoon (12–3 pm)</option>
                      <option>Evening (5–8 pm)</option>
                    </select>
                  </label>
                </div>

                <label className="block font-label text-xs font-semibold text-on-surface-variant">
                  Delivery Address
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 w-full rounded-DEFAULT border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
              </div>

              {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        {items.length > 0 && !receipt && (
          <div className="border-t border-outline-variant p-4">
            <button
              type="button"
              onClick={() => void handleCheckout()}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-label text-sm font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? "Confirming Order..."
                : `Confirm Direct Order · ₹${grandTotal.toFixed(0)}`}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
