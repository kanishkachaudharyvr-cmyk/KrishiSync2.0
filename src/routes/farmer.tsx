import { createRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Route as RootRoute } from "./__root";
import { useEffect, useState } from "react";
import {
  ChevronDown,
  Droplets,
  Loader2,
  Route as RouteIcon,
  Sparkles,
  Truck,
} from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import {
  fetchArbitrage,
  fetchDashboard,
  reclusterRoutesApi,
  updateOrderStatusApi,
} from "@/lib/api";
import { useRole } from "@/lib/role-context";
import { useCart } from "@/lib/cart-context";
import { useLanguage } from "@/lib/language-context";
import { ui } from "@/lib/languages";

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/farmer",
  validateSearch: (search: Record<string, unknown>): { action?: "list" | undefined } =>
    search["action"] === "list" ? { action: "list" as const } : {},
  component: FarmerDesk,
});

const statusStyles: Record<string, string> = {
  Packing: "bg-secondary-container text-on-secondary-container",
  "In Transit": "bg-primary-container text-on-primary-container",
  Delivered: "bg-primary text-on-primary",
};

const ARBITRAGE_CROPS = [
  "Red Onion",
  "Vine Tomato",
  "Sharbati Wheat",
  "Alphonso Mango",
  "Tender Okra",
  "Chipsona Potato",
];

function FarmerDesk() {
  const { action } = Route.useSearch();
  const { farmer } = useRole();
  const { setGraderOpen } = useCart();
  const { lang } = useLanguage();
  const queryClient = useQueryClient();

  const [arbCrop, setArbCrop] = useState("Red Onion");
  const [arbQty, setArbQty] = useState(200);
  const [arbGrade, setArbGrade] = useState("Grade A");

  useEffect(() => {
    if (action === "list") setGraderOpen(true);
  }, [action, setGraderOpen]);

  useEffect(() => {
    if (window.location.hash === "#logistics-corridors") {
      window.setTimeout(() => {
        document.getElementById("logistics-corridors")?.scrollIntoView({ behavior: "smooth" });
      }, 150);
    }
  }, []);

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
    mutationFn: ({
      id,
      nextStatus,
    }: {
      id: number;
      nextStatus: "Packing" | "In Transit" | "Delivered";
    }) => updateOrderStatusApi(id, nextStatus),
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

  const maxChannelNet = arb
    ? Math.max(1, ...arb.channels.map((c) => c.net_farmer_payout))
    : 1;

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-[1344px] flex-1 flex-col gap-6 px-4 py-6 lg:px-8">
        {/* 1. Cockpit Header Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-2xl font-bold tracking-tight text-on-surface lg:text-4xl">
              {ui(lang, "cockpitTitle")} · {data?.active_farmer?.village || farmer.village}
            </h1>
            <Link
              to="/settings"
              className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container px-3.5 py-1.5 font-label text-xs font-semibold text-on-surface card-ambient transition-colors hover:border-primary"
            >
              <span className="ks-pulse-dot h-2 w-2 rounded-full bg-primary" />
              <span>
                {data?.active_farmer?.full_name || farmer.name} · ID #{farmer.id}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-on-surface-variant" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => poolMut.mutate()}
              disabled={poolMut.isPending}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-4 py-2.5 font-label text-xs font-semibold text-on-surface transition-colors hover:border-primary disabled:opacity-60"
            >
              {poolMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              ) : (
                <RouteIcon className="h-4 w-4 text-on-surface-variant" />
              )}
              <span>{poolMut.isSuccess ? "Routes Synced ✓" : "Re-Optimize Routes"}</span>
            </button>

            <button
              type="button"
              onClick={() => setGraderOpen(true)}
              className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 font-label text-xs font-bold text-on-primary transition-opacity hover:opacity-90"
            >
              + Grade &amp; List New Lot
            </button>
          </div>
        </section>

        {/* 2. Top 4 KPI Tiles with Sparklines */}
        <section
          aria-label="Farmer key performance indicators"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-xs font-semibold text-on-surface-variant">
                Direct Revenue (GMV)
              </span>
              <span className="rounded-full bg-primary-container px-2 py-0.5 font-mono text-[11px] font-semibold text-on-primary-container tabular-nums">
                {metrics?.total_orders ?? 0} orders
              </span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <p className="font-mono text-2xl font-bold text-on-surface tabular-nums">
                ₹{(metrics?.platform_gmv_inr ?? 0).toLocaleString("en-IN")}
              </p>
              <svg width="64" height="24" viewBox="0 0 64 24" fill="none" aria-hidden="true">
                <path
                  d="M2 20L14 16L26 18L38 10L50 12L62 3"
                  stroke="#10B981"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </article>

          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-xs font-semibold text-on-surface-variant">
                Active AI-Graded Lots
              </span>
              <span className="rounded-full bg-primary-container px-2 py-0.5 font-mono text-[11px] font-semibold text-on-primary-container tabular-nums">
                {metrics?.active_farmers ?? 0} farmers
              </span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <p className="font-mono text-2xl font-bold text-on-surface tabular-nums">
                {metrics?.active_lots ?? 0} Lots
              </p>
              <svg width="64" height="24" viewBox="0 0 64 24" fill="none" aria-hidden="true">
                <path
                  d="M2 18L16 14L28 15L42 8L52 9L62 4"
                  stroke="#10B981"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </article>

          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-xs font-semibold text-on-surface-variant">
                Freight Saved via Pooling
              </span>
              <span className="rounded-full bg-secondary-container px-2 py-0.5 font-mono text-[11px] font-semibold text-on-secondary-container tabular-nums">
                {routes.length} corridors
              </span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <p className="font-mono text-2xl font-bold text-emerald-deep tabular-nums">
                {metrics?.avg_pooled_freight_savings_pct ?? 0}%
              </p>
              <svg width="64" height="24" viewBox="0 0 64 24" fill="none" aria-hidden="true">
                <path
                  d="M2 19L15 17L28 12L40 13L52 6L62 5"
                  stroke="#006C49"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </article>

          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <span className="font-label text-xs font-semibold text-on-surface-variant">
              Platform Fee Collected (5% Buyer)
            </span>
            <div className="flex items-end justify-between gap-2">
              <p className="font-mono text-2xl font-bold text-on-surface tabular-nums">
                ₹{(metrics?.platform_fee_revenue_inr ?? 0).toLocaleString("en-IN")}
              </p>
              <span className="rounded-full bg-primary-container px-2.5 py-0.5 font-mono text-[11px] font-semibold text-on-primary-container tabular-nums">
                Farmer ₹0
              </span>
            </div>
          </article>
        </section>

        {/* 3. Hero Intelligence Row (8 cols + 4 cols) */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: AI Mandi & Spoilage Arbitrage Simulator */}
          <article className="flex flex-col justify-between gap-5 rounded-lg border border-outline-variant bg-surface-container p-6 card-ambient lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-2xl font-bold text-on-surface">
                  AI Mandi &amp; Spoilage Arbitrage Simulator
                </h2>
                <p className="mt-0.5 text-sm text-on-surface-variant">
                  Real-time net payout comparison after APMC commission, freight &amp; weather
                  spoilage.
                </p>
              </div>
              <span className="rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 font-mono text-[11px] text-emerald-deep">
                {arb?.mandi_source === "agmarknet-live"
                  ? `Agmarknet Live (${arb.mandi_market || "APMC"})`
                  : "Sample APMC Benchmark (Offline)"}
              </span>
            </div>

            {/* Top Control Strip */}
            <div className="grid grid-cols-1 gap-3 rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3.5 sm:grid-cols-3">
              <label className="flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                Crop
                <select
                  value={arbCrop}
                  onChange={(e) => setArbCrop(e.target.value)}
                  className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 text-sm font-normal text-on-surface focus:border-primary focus:outline-none"
                >
                  {ARBITRAGE_CROPS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                Quantity (kg)
                <input
                  type="number"
                  min={10}
                  step={10}
                  value={arbQty}
                  onChange={(e) => setArbQty(Math.max(10, Number(e.target.value) || 100))}
                  className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 font-mono text-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 font-label text-[11px] font-semibold text-on-surface-variant">
                AI Grade
                <select
                  value={arbGrade}
                  onChange={(e) => setArbGrade(e.target.value)}
                  className="rounded-DEFAULT border border-outline-variant bg-surface-container px-3 py-2 text-sm font-normal text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="Grade A">Grade A</option>
                  <option value="Grade B">Grade B</option>
                  <option value="Grade C">Grade C</option>
                </select>
              </label>
            </div>

            {/* 3 Horizontal Comparison Cards with Profit Bars */}
            {arbLoading && !arb ? (
              <div className="flex items-center gap-2 py-8 text-sm text-on-surface-variant">
                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Calculating arbitrage...
              </div>
            ) : (
              arb && (
                <div className="flex flex-col gap-3">
                  {arb.channels.map((ch, idx) => {
                    const isBest = ch.name === arb.recommended_channel;
                    const widthPct = Math.max(
                      12,
                      Math.round((ch.net_farmer_payout / maxChannelNet) * 100),
                    );
                    const barColor =
                      idx === 0 ? "bg-secondary" : isBest ? "bg-primary" : "bg-emerald-deep";

                    return (
                      <div
                        key={ch.name}
                        className={
                          "flex flex-col gap-2 rounded-DEFAULT border p-4 " +
                          (isBest
                            ? "border-primary bg-primary-container/35"
                            : "border-outline-variant bg-surface-container-low")
                        }
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-title text-sm font-bold text-on-surface">
                              {ch.name}
                            </span>
                            {isBest ? (
                              <span className="rounded-full bg-primary px-2.5 py-0.5 font-mono text-[11px] font-bold text-on-primary tabular-nums">
                                RECOMMENDED · +₹{arb.net_uplift_inr.toLocaleString("en-IN")} NET GAIN
                              </span>
                            ) : (
                              <span className="font-label text-[11px] text-on-surface-variant">
                                {ch.deduction_note}
                              </span>
                            )}
                          </div>
                          <span
                            className={
                              "font-mono text-2xl font-bold tabular-nums " +
                              (isBest ? "text-emerald-deep" : "text-on-surface")
                            }
                          >
                            ₹{ch.net_farmer_payout.toLocaleString("en-IN")}
                          </span>
                        </div>
                        <div
                          className={
                            "h-2.5 w-full overflow-hidden rounded-full " +
                            (isBest ? "bg-surface-container" : "bg-outline-variant")
                          }
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <p className="rounded-DEFAULT border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-xs font-medium text-on-surface-variant">
                    {arb.recommendation_reason}
                  </p>

                  {arb.grade_comparison && arb.grade_comparison.length > 0 && (
                    <div className="rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                        <span className="font-label text-xs font-bold text-on-surface">
                          How AI Grade Changes Your Money ({arb.crop} · ₹/quintal Net)
                        </span>
                        {arb.unit_economics && (
                          <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                            5% Buyer Fee: ₹{arb.unit_economics.buyer_platform_fee_5pct_inr} · AI Cost: ₹
                            {arb.unit_economics.ai_grade_cost_inr.toFixed(2)}/lot
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {arb.grade_comparison.map((row) => (
                          <div
                            key={row.grade}
                            className={
                              "rounded-DEFAULT border px-3 py-2 text-xs " +
                              (row.grade === arb.quality_grade
                                ? "border-primary bg-primary-container/35"
                                : "border-outline-variant bg-surface-container")
                            }
                          >
                            <div className="flex items-center justify-between font-mono font-bold">
                              <span>{row.grade}</span>
                              <span className="text-emerald-deep tabular-nums">
                                ₹{row.net_per_quintal_inr.toLocaleString("en-IN")}/qtl
                              </span>
                            </div>
                            <p className="mt-1 truncate font-label text-[11px] text-on-surface-variant">
                              Best: {row.recommended_channel}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}
          </article>

          {/* Right: Dark #0B2419 Live Field Telemetry */}
          <aside className="telemetry-glow flex flex-col justify-between gap-5 rounded-lg border border-command-surface bg-command-panel p-6 text-on-command-panel lg:col-span-4">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs font-semibold text-on-command-surface">
                  Live Field Telemetry
                </span>
                <span className="rounded-full border border-on-command-surface/20 bg-command-surface px-2.5 py-0.5 font-mono text-[11px] text-primary-container">
                  {weather?.source || "open-meteo"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-DEFAULT border border-on-command-surface/15 bg-command-surface p-3.5">
                  <span className="font-label text-[11px] text-on-command-surface/75">
                    Temperature
                  </span>
                  <p className="mt-1 font-mono text-3xl font-bold text-on-command-panel tabular-nums">
                    {weather ? `${weather.temperature_c}°C` : "—"}
                  </p>
                </div>
                <div className="rounded-DEFAULT border border-on-command-surface/15 bg-command-surface p-3.5">
                  <span className="font-label text-[11px] text-on-command-surface/75">
                    Humidity
                  </span>
                  <p className="mt-1 font-mono text-3xl font-bold text-on-command-panel tabular-nums">
                    {weather ? `${weather.humidity_pct}%` : "—"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 py-1">
                <div className="flex items-center gap-1.5">
                  <Droplets className="h-4 w-4 text-primary" />
                  <span className="font-mono text-xs text-on-command-surface tabular-nums">
                    72h Rain Risk: {weather?.rain_probability_72h ?? 0}%
                  </span>
                </div>
                <span className="rounded-full bg-primary px-3 py-1 font-mono text-[11px] font-bold text-on-primary">
                  {weather?.spoilage_risk || "LOW"} SPOILAGE RISK
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 rounded-DEFAULT border border-primary/40 bg-command-surface p-4">
              <div className="flex items-center gap-1.5 text-primary">
                <Sparkles className="h-4 w-4" />
                <span className="font-label text-xs font-semibold">
                  AI Harvest &amp; Dispatch Advisory
                </span>
              </div>
              <p className="text-xs leading-relaxed text-on-command-surface/90">
                {weather?.advisory ||
                  "Fetching regional weather telemetry to compute safe transit window..."}
              </p>
            </div>
          </aside>
        </section>

        {/* 4. Shared Milk-Run Logistics Corridors */}
        <section id="logistics-corridors" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-2xl font-bold text-on-surface">
              Shared Milk-Run Logistics Corridors
            </h2>
            <span className="font-mono text-xs font-semibold text-emerald-deep tabular-nums">
              {routes.length} Active Corridors · 180 km Radius Clustering
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {routes.map((r) => (
              <article
                key={r.id}
                className="ks-card flex flex-col justify-between gap-4 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-title text-base font-bold text-on-surface">
                      {r.corridor_name}
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-on-surface-variant tabular-nums">
                      ₹{r.pooled_freight_per_kg}/kg pooled vs ₹{r.solo_freight_per_kg}/kg solo ·{" "}
                      {r.pickup_window}
                    </p>
                  </div>
                  <span className="rounded-full bg-primary-container px-3 py-1 font-mono text-xs font-semibold text-on-primary-container tabular-nums">
                    -{r.savings_percent}% Freight Cost
                  </span>
                </div>

                {/* Visual Horizontal Node Timeline */}
                <div className="flex flex-col gap-2.5 rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3.5">
                  <div className="flex items-center px-4">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-surface-container bg-primary" />
                    <div className="h-1 flex-1 bg-primary" />
                    {r.stops.length > 1 && (
                      <>
                        <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-surface-container bg-primary" />
                        <div className="h-1 flex-1 bg-command-panel" />
                      </>
                    )}
                    <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-command-panel">
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {r.stops.slice(0, 2).map((s) => (
                      <span
                        key={s.lot_id}
                        className="rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 font-label text-xs font-medium text-on-surface"
                      >
                        {s.village} ({s.quantity_kg} kg)
                      </span>
                    ))}
                    <span className="rounded-full bg-command-panel px-2.5 py-0.5 font-label text-xs font-semibold text-on-command-panel">
                      {r.hub_destination}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3 font-mono text-xs tabular-nums">
                  <span className="text-on-surface">
                    {r.total_weight_kg} kg · {r.farmer_count} Farmer(s)
                  </span>
                  <span className="font-semibold text-emerald-deep">
                    CO₂ Saved: {r.co2_saved_kg} kg
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 5. Bottom Operations Row (8 cols + 4 cols) */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Live Order Fulfillment Table */}
          <article className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-6 card-ambient lg:col-span-8">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-2xl font-bold text-on-surface">
                Live Order Fulfillment
              </h2>
              <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                {orders.length} Orders in DB
              </span>
            </div>

            {isLoading ? (
              <p className="text-sm text-on-surface-variant">Loading orders...</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[38rem] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-outline-variant font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                      <th className="py-2.5 pr-3">Order</th>
                      <th className="px-3 py-2.5">Buyer &amp; Segment</th>
                      <th className="px-3 py-2.5">Lot Weight</th>
                      <th className="px-3 py-2.5">Farmer Payout</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="py-2.5 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant text-sm">
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 pr-3 font-mono text-xs font-semibold text-on-surface tabular-nums">
                          {o.order_code}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-on-surface">{o.buyer_name}</span>
                            <span className="rounded-full bg-surface-container-low border border-outline-variant px-2 py-0.5 font-label text-[10px] font-semibold text-on-surface-variant">
                              {o.buyer_type}
                            </span>
                            {o.is_sample && (
                              <span className="rounded-full bg-secondary-container px-2 py-0.5 font-mono text-[10px] font-semibold text-on-secondary-container">
                                Sample
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-on-surface tabular-nums">
                          {o.crop_name} · {o.quantity_kg} kg
                        </td>
                        <td className="px-3 py-3 font-mono text-xs font-bold text-emerald-deep tabular-nums">
                          ₹{o.subtotal_farmer_payout.toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-[11px] font-semibold ${
                              statusStyles[o.status] || "bg-surface-container-low"
                            }`}
                          >
                            {o.status}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          {o.status === "Packing" ? (
                            <button
                              type="button"
                              onClick={() =>
                                statusMut.mutate({ id: o.id, nextStatus: "In Transit" })
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-command-panel px-3 py-1 font-label text-[11px] font-semibold text-on-command-panel transition-colors hover:bg-primary hover:text-on-primary"
                            >
                              <Truck className="h-3 w-3" /> Dispatch →
                            </button>
                          ) : o.status === "In Transit" ? (
                            <button
                              type="button"
                              onClick={() =>
                                statusMut.mutate({ id: o.id, nextStatus: "Delivered" })
                              }
                              className="rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 font-label text-[11px] font-semibold text-on-surface hover:border-primary"
                            >
                              Mark Delivered
                            </button>
                          ) : (
                            <span className="font-mono text-xs text-on-surface-variant">
                              Settled
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>

          {/* Active DB Inventory */}
          <aside className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-6 card-ambient lg:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-lg font-bold text-on-surface">Active DB Inventory</h2>
              <span className="font-mono text-xs font-semibold text-emerald-deep tabular-nums">
                {listings.length} Lots Live
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {listings.slice(0, 5).map((l) => {
                const pct = Math.min(100, Math.max(15, Math.round((l.quantity_kg / (l.quantity_kg + 100)) * 100)));
                return (
                  <div
                    key={l.id}
                    className="flex flex-col gap-1.5 rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-title text-sm font-bold text-on-surface">
                        {l.crop_name}
                      </span>
                      <span className="shrink-0 rounded-full bg-primary-container px-2 py-0.5 font-mono text-[10px] font-semibold text-on-primary-container">
                        {l.quality_grade}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant tabular-nums">
                      <span>
                        {l.quantity_kg} {l.unit} · ₹{l.price_per_kg}/{l.unit}
                      </span>
                      <span className="font-semibold text-on-surface">{l.shelf_life_days}d</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-outline-variant">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
