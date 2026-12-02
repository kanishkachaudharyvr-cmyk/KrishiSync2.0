import { createRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Route as RootRoute } from "./__root";
import { useEffect, useState } from "react";
import {
  CloudSun,
  Droplets,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  Route as RouteIcon,
  TrendingUp,
  Truck,
} from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ListLotDialog } from "@/components/list-lot-dialog";
import {
  fetchArbitrage,
  fetchDashboard,
  reclusterRoutesApi,
  updateOrderStatusApi,
} from "@/lib/api";
import { useRole } from "@/lib/role-context";

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/farmer",
  validateSearch: (search: Record<string, unknown>) => ({
    action: search["action"] === "list" ? ("list" as const) : undefined,
  }),
  component: FarmerDesk,
});

const statusStyles: Record<string, string> = {
  Packing: "bg-accent text-accent-foreground",
  "In Transit": "bg-amber-100 text-amber-800",
  Delivered: "bg-secondary text-secondary-foreground",
};

const ARBITRAGE_CROPS = ["Red Onion", "Vine Tomato", "Sharbati Wheat", "Alphonso Mango", "Tender Okra", "Chipsona Potato"];

function FarmerDesk() {
  const { action } = Route.useSearch();
  const { farmer } = useRole();
  const queryClient = useQueryClient();

  const [dialog, setDialog] = useState(false);
  const [arbCrop, setArbCrop] = useState("Red Onion");
  const [arbQty, setArbQty] = useState(200);
  const [arbGrade, setArbGrade] = useState("Grade A");

  useEffect(() => {
    if (action === "list") setDialog(true);
  }, [action]);

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-data", farmer.id],
    queryFn: () => fetchDashboard(farmer.id),
  });

  const { data: arbData, isFetching: arbLoading } = useQuery({
    queryKey: ["arbitrage", arbCrop, arbQty, arbGrade, farmer.state],
    queryFn: () =>
      fetchArbitrage({
        crop: arbCrop,
        quantity_kg: arbQty,
        grade: arbGrade,
        state: farmer.state || "Maharashtra",
      }),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, nextStatus }: { id: number; nextStatus: "Packing" | "In Transit" | "Delivered" }) =>
      updateOrderStatusApi(id, nextStatus),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard-data"] }),
  });

  const poolMut = useMutation({
    mutationFn: () => reclusterRoutesApi(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard-data"] }),
  });

  const metrics = data?.platform_metrics;
  const weather = data?.weather;
  const listings = data?.marketplace_listings ?? [];
  const orders = data?.recent_orders ?? [];
  const routes = data?.pooled_routes ?? [];
  const arb = arbData?.arbitrage;

  return (
    <div className="min-h-screen field-bg">
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-10">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              नमस्कार, {data?.active_farmer?.full_name || farmer.name} ·{" "}
              {data?.active_farmer?.village || farmer.village}
            </p>
            <h1 className="mt-1 truncate text-3xl sm:text-4xl">Farmer AI Desk</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setDialog(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              AI Grade & List Lot
            </button>
            <button
              onClick={() => poolMut.mutate()}
              disabled={poolMut.isPending}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-60"
            >
              {poolMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              ) : (
                <RefreshCw className="h-4 w-4 text-primary" />
              )}
              Re-Cluster Pickup Routes
            </button>
          </div>
        </header>

        <ListLotDialog open={dialog} onClose={() => setDialog(false)} />

        {/* Live DB KPIs */}
        <section className="mt-7 grid gap-4 md:grid-cols-4">
          {[
            [
              `₹${(metrics?.platform_gmv_inr ?? 0).toLocaleString("en-IN")}`,
              "Live direct GMV",
              `${metrics?.total_orders ?? 0} total orders in DB`,
            ],
            [
              String(metrics?.active_lots ?? 0),
              "Active AI-graded lots",
              `${metrics?.active_farmers ?? 0} onboarded farmers`,
            ],
            [
              `${metrics?.avg_pooled_freight_savings_pct ?? 0}%`,
              "Pooled freight savings",
              `${routes.length} active milk-run corridors`,
            ],
            [
              `₹${(metrics?.platform_fee_revenue_inr ?? 0).toLocaleString("en-IN")}`,
              "Platform fee (5% buyer)",
              "Farmers pay ₹0 listing fee",
            ],
          ].map(([v, l, s]) => (
            <div key={l} className="bento-tile p-5">
              <p className="font-display text-3xl">{v}</p>
              <p className="mt-1 text-sm text-foreground">{l}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{s}</p>
            </div>
          ))}
        </section>

        {/* AI Mandi & Weather Arbitrage + Live Open-Meteo Weather */}
        <section className="mt-4 grid gap-4 lg:grid-cols-3">
          <div className="bento-tile p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl">AI Mandi & Spoilage Arbitrage Engine</h2>
                <p className="text-xs text-muted-foreground">
                  Compares net profit after APMC commission, freight & live weather spoilage risk.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-primary">
                <TrendingUp className="h-3.5 w-3.5" />
                {arb?.mandi_source || "live-intel"}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="text-xs text-muted-foreground">
                Crop
                <select
                  value={arbCrop}
                  onChange={(e) => setArbCrop(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                >
                  {ARBITRAGE_CROPS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-muted-foreground">
                Lot Quantity (kg)
                <input
                  type="number"
                  min={10}
                  step={10}
                  value={arbQty}
                  onChange={(e) => setArbQty(Math.max(10, Number(e.target.value) || 100))}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="text-xs text-muted-foreground">
                AI Quality Grade
                <select
                  value={arbGrade}
                  onChange={(e) => setArbGrade(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="Grade A">Grade A</option>
                  <option value="Grade B">Grade B</option>
                  <option value="Grade C">Grade C</option>
                </select>
              </label>
            </div>

            {arbLoading && !arb ? (
              <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Calculating arbitrage...
              </div>
            ) : (
              arb && (
                <div className="mt-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    {arb.channels.map((ch) => {
                      const isBest = ch.name === arb.recommended_channel;
                      return (
                        <div
                          key={ch.name}
                          className={
                            "rounded-2xl border p-4 " +
                            (isBest
                              ? "border-primary bg-accent"
                              : "border-border bg-background")
                          }
                        >
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-foreground">{ch.name}</p>
                            {isBest && (
                              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                                Best
                              </span>
                            )}
                          </div>
                          <p className="mt-2 font-display text-2xl text-foreground">
                            ₹{ch.net_farmer_payout.toLocaleString("en-IN")}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            ₹{ch.rate_per_kg}/kg · -{`₹${ch.deductions.toLocaleString("en-IN")}`} costs
                          </p>
                          <p className="mt-1.5 text-[11px] text-muted-foreground">{ch.deduction_note}</p>
                        </div>
                      );
                    })}
                  </div>
                  <p className="rounded-xl bg-secondary/50 px-4 py-2.5 text-xs font-medium text-secondary-foreground">
                    {arb.recommendation_reason}
                  </p>
                </div>
              )
            )}
          </div>

          {/* Live Open-Meteo Weather */}
          <div className="bento-tile flex flex-col gap-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl">Live Field Weather</h2>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px] text-secondary-foreground">
                {weather?.source || "open-meteo"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <CloudSun className="h-8 w-8 text-harvest" />
              <div>
                <p className="font-display text-2xl">
                  {weather ? `${weather.temperature_c}°C` : "—"}
                </p>
                <p className="text-sm text-muted-foreground">{weather?.location || farmer.village}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Droplets className="h-8 w-8 text-primary" />
              <div>
                <p className="font-display text-2xl">
                  {weather ? `${weather.humidity_pct}%` : "—"}
                </p>
                <p className="text-sm text-muted-foreground">
                  72h rain prob: {weather?.rain_probability_72h ?? 0}% · Risk:{" "}
                  <strong>{weather?.spoilage_risk || "LOW"}</strong>
                </p>
              </div>
            </div>
            <div className="mt-auto rounded-xl bg-accent p-4 text-xs text-accent-foreground">
              <p className="font-semibold uppercase tracking-wide">{weather?.alert}</p>
              <p className="mt-1 leading-relaxed">{weather?.advisory}</p>
            </div>
          </div>
        </section>

        {/* Shared Milk-Run Logistics Corridors */}
        <section className="mt-4 bento-tile p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-xl">
                <RouteIcon className="h-5 w-5 text-primary" />
                Shared Rural Milk-Run Logistics Corridors
              </h2>
              <p className="text-xs text-muted-foreground">
                AI clusters nearby farms within 180 km into one shared pickup tempo, cutting freight
                costs vs. solo dispatch.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {routes.map((r) => (
              <div key={r.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-sm text-foreground">{r.corridor_name}</p>
                    <p className="text-xs text-muted-foreground">
                      Hub: {r.hub_destination} · {r.pickup_window}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                    -{r.savings_percent}% freight
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-secondary/40 p-2.5 text-xs">
                  <div>
                    <p className="text-muted-foreground">Pooled Load</p>
                    <p className="font-semibold">{r.total_weight_kg} kg ({r.lot_count} lots)</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Freight Rate</p>
                    <p className="font-semibold">
                      ₹{r.pooled_freight_per_kg}/kg{" "}
                      <span className="line-through text-muted-foreground font-normal">
                        ₹{r.solo_freight_per_kg}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">CO₂ Saved</p>
                    <p className="font-semibold">{r.co2_saved_kg} kg</p>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {r.stops.map((s) => (
                    <span
                      key={s.lot_id}
                      className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] text-muted-foreground"
                    >
                      {s.farmer_name} ({s.crop_name} · {s.quantity_kg} kg)
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Live Orders + Live Lots */}
        <section className="mt-4 grid gap-4 lg:grid-cols-3">
          <div className="bento-tile p-6 lg:col-span-2">
            <h2 className="text-xl">Live Direct Orders (Update Status)</h2>
            {isLoading ? (
              <p className="mt-4 text-sm text-muted-foreground">Loading orders...</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[38rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="pb-3 font-medium">Order</th>
                      <th className="pb-3 font-medium">Buyer</th>
                      <th className="pb-3 font-medium">Lot</th>
                      <th className="pb-3 font-medium">Farmer Payout</th>
                      <th className="pb-3 font-medium">Status & Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id} className="border-t border-border">
                        <td className="py-3 font-medium">{o.order_code}</td>
                        <td className="py-3 text-muted-foreground">
                          <span className="block text-foreground">{o.buyer_name}</span>
                          <span className="text-xs">{o.buyer_type}</span>
                        </td>
                        <td className="py-3 text-muted-foreground">
                          {o.crop_name} · {o.quantity_kg} kg
                        </td>
                        <td className="py-3">
                          <span className="font-medium">₹{o.subtotal_farmer_payout}</span>
                          <span className="block text-[11px] text-muted-foreground">
                            +₹{o.platform_logistics_fee} buyer fee
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs ${
                                statusStyles[o.status] || "bg-secondary"
                              }`}
                            >
                              {o.status}
                            </span>
                            {o.status === "Packing" && (
                              <button
                                onClick={() =>
                                  statusMut.mutate({ id: o.id, nextStatus: "In Transit" })
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs hover:bg-secondary"
                              >
                                <Truck className="h-3 w-3 text-primary" /> Dispatch
                              </button>
                            )}
                            {o.status === "In Transit" && (
                              <button
                                onClick={() =>
                                  statusMut.mutate({ id: o.id, nextStatus: "Delivered" })
                                }
                                className="rounded-full border border-primary/40 bg-accent px-2.5 py-1 text-xs text-primary hover:bg-primary hover:text-primary-foreground"
                              >
                                Mark Delivered
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bento-tile p-6">
            <h2 className="text-xl">Live DB Lots ({listings.length})</h2>
            <ul className="mt-4 space-y-3.5">
              {listings.slice(0, 6).map((l) => (
                <li key={l.id} className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-lg">
                    {l.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {l.crop_name} · <span className="text-xs text-primary">{l.quality_grade}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {l.quantity_kg} {l.unit} · ₹{l.price_per_kg}/{l.unit} · {l.shelf_life_days}d shelf
                    </p>
                  </div>
                  <PackageCheck className="h-4 w-4 shrink-0 text-primary" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
