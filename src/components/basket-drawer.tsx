import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Minus, Plus, ShoppingBasket, Trash2, X } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { useRole } from "@/lib/role-context";
import { checkoutBasketApi } from "@/lib/api";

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

  if (!drawerOpen) return null;

  const netSavings = Math.max(0, Number((mandiRetailTotal - grandTotal).toFixed(2)));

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
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/30 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBasket className="h-5 w-5 text-primary" />
            <h2 className="font-display text-xl">Farm Basket</h2>
          </div>
          <button
            onClick={() => {
              setReceipt("");
              setDrawerOpen(false);
            }}
            aria-label="Close basket"
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {receipt ? (
            <div className="rounded-2xl border border-primary/30 bg-accent p-5 text-foreground">
              <div className="flex items-center gap-2 font-medium text-primary">
                <CheckCircle2 className="h-5 w-5" />
                Order Confirmed & Assigned to Pickup Route
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{receipt}</p>
              <p className="mt-3 text-xs text-muted-foreground">
                Live stock and Farmer Desk orders have been updated in the database.
              </p>
              <button
                onClick={() => {
                  setReceipt("");
                  setDrawerOpen(false);
                }}
                className="mt-4 w-full rounded-full bg-primary py-2.5 text-sm font-medium text-primary-foreground"
              >
                Continue Browsing
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              Your basket is empty. Add fresh AI-graded produce lots from the market to see live
              farmer payout & shared-freight savings.
            </div>
          ) : (
            <div className="space-y-4">
              <ul className="space-y-3">
                {items.map(({ listing, quantity }) => (
                  <li
                    key={listing.id}
                    className="rounded-2xl border border-border bg-background p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-sm">
                          {listing.emoji} {listing.crop_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {listing.farmer_name} · {listing.village} · {listing.quality_grade}
                        </p>
                      </div>
                      <button
                        onClick={() => removeItem(listing.id)}
                        aria-label="Remove item"
                        className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateQty(listing.id, quantity - 1)}
                          className="grid h-7 w-7 place-items-center rounded-full border border-border bg-card hover:bg-secondary"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[3.5rem] text-center text-sm font-medium">
                          {quantity} {listing.unit}
                        </span>
                        <button
                          onClick={() => updateQty(listing.id, quantity + 5)}
                          className="grid h-7 w-7 place-items-center rounded-full border border-border bg-card hover:bg-secondary"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-sm font-semibold">
                        ₹{(listing.price_per_kg * quantity).toFixed(0)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="rounded-2xl border border-border bg-secondary/40 p-4 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Transparent Unit Economics
                </p>
                <div className="mt-2.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">100% Direct Farmer Payout</span>
                    <span className="font-medium">₹{farmerSubtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      KrishiSync Pooled Freight & Platform Fee (5%)
                    </span>
                    <span className="font-medium">₹{platformFee.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 font-semibold">
                    <span>Total Payable</span>
                    <span>₹{grandTotal.toFixed(2)}</span>
                  </div>
                  {netSavings > 0 && (
                    <p className="pt-1 text-xs font-medium text-primary">
                      You save ₹{netSavings.toFixed(0)} vs. traditional mandi-retail chain
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <label className="block text-xs font-medium text-muted-foreground">
                  Buyer Segment
                  <select
                    value={buyerType}
                    onChange={(e) => setBuyerType(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    {BUYER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-muted-foreground">
                  Buyer / Business Name
                  <input
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                    placeholder="e.g. Spice Route Kitchen"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs font-medium text-muted-foreground">
                    Phone
                    <input
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="block text-xs font-medium text-muted-foreground">
                    Delivery Slot
                    <select
                      value={slot}
                      onChange={(e) => setSlot(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                    >
                      <option>Morning (7–10 am)</option>
                      <option>Afternoon (12–3 pm)</option>
                      <option>Evening (5–8 pm)</option>
                    </select>
                  </label>
                </div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Delivery Address
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
              </div>

              {error && <p className="text-xs font-medium text-red-600">{error}</p>}
            </div>
          )}
        </div>

        {items.length > 0 && !receipt && (
          <div className="border-t border-border p-4">
            <button
              onClick={() => void handleCheckout()}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Confirming order..." : `Place Direct Order · ₹${grandTotal.toFixed(0)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
