import { useState, type FormEvent } from "react";
import { createRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Route as RootRoute } from "./__root";
import {
  BarChart3,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  Route as RouteIcon,
  ScanLine,
  ShieldCheck,
  TrendingUp,
  Truck,
  UserRound,
  Wallet,
} from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ProduceCard } from "@/components/produce-card";
import { fetchDashboard, joinWaitlistApi } from "@/lib/api";
import { useRole } from "@/lib/role-context";
import { useCart } from "@/lib/cart-context";
import { useLanguage } from "@/lib/language-context";
import { ui } from "@/lib/languages";
import { getCropImage } from "@/lib/crop-images";

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/",
  component: Home,
});

function Home() {
  const { farmer } = useRole();
  const { setGraderOpen } = useCart();
  const { lang } = useLanguage();
  const queryClient = useQueryClient();

  const [wlName, setWlName] = useState("");
  const [wlVillage, setWlVillage] = useState("Lasalgaon, Nashik");
  const [wlCrop, setWlCrop] = useState("Red Onion");
  const [wlPhone, setWlPhone] = useState("");
  const [wlRole, setWlRole] = useState("Farmer");
  const [wlMsg, setWlMsg] = useState("");
  const [wlErr, setWlErr] = useState("");

  const { data } = useQuery({
    queryKey: ["dashboard-data", farmer.id],
    queryFn: () => fetchDashboard(farmer.id),
  });

  const wlMut = useMutation({
    mutationFn: joinWaitlistApi,
    onSuccess: (res) => {
      setWlErr("");
      setWlMsg(res.message);
      setWlName("");
      setWlPhone("");
      void queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    },
    onError: (err) => {
      setWlMsg("");
      setWlErr(err instanceof Error ? err.message : "Could not join waitlist.");
    },
  });

  function submitWaitlist(e: FormEvent) {
    e.preventDefault();
    setWlMsg("");
    setWlErr("");
    wlMut.mutate({
      full_name: wlName,
      village: wlVillage,
      crop: wlCrop,
      whatsapp_phone: wlPhone,
      role: wlRole,
    });
  }

  const listings = data?.marketplace_listings ?? [];
  const metrics = data?.platform_metrics;
  const firstRoute = data?.pooled_routes?.[0];
  const dataStatus = data?.data_status;
  const waitlist = data?.waitlist_summary;
  const heroLot =
    listings.find((l) => l.crop_name.toLowerCase().includes("onion")) ||
    listings.find((l) => l.crop_name.toLowerCase().includes("tomato")) ||
    listings[0];

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-[1344px] flex-1 flex-col gap-10 px-4 py-6 lg:px-8">
        {/* 1. Dark #0B2419 Hero Split Showcase */}
        <section className="hero-emerald-glow rounded-xl border border-command-surface bg-command-panel p-6 text-on-command-panel lg:p-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* Left Copy & CTAs */}
            <div className="flex flex-col items-start gap-5 lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-command-surface px-3 py-1 font-mono text-xs text-primary-container">
                <span className="ks-pulse-dot h-2 w-2 rounded-full bg-primary" />
                {ui(lang, "heroBadge")}
              </span>

              <h1 className="font-display text-[32px] font-extrabold leading-[1.12] tracking-tight text-on-command-panel lg:text-[48px]">
                {ui(lang, "heroTitle")}
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-on-command-surface/85">
                {ui(lang, "heroDesc")}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/market"
                  search={{ q: "" }}
                  className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 font-label text-sm font-bold text-on-primary transition-opacity hover:opacity-90"
                >
                  {ui(lang, "exploreMarket")}
                </Link>
                <button
                  type="button"
                  onClick={() => setGraderOpen(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-on-command-surface/30 bg-command-surface/65 px-6 py-3 font-label text-sm font-semibold text-on-command-panel transition-colors hover:border-primary"
                >
                  <Camera className="h-4 w-4 text-primary" />
                  {ui(lang, "tryGrader")}
                </button>
              </div>
            </div>

            {/* Right Interactive AI Vision Preview Card */}
            <div className="lg:col-span-5">
              <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-command-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ScanLine className="h-4 w-4 text-primary" />
                    <span className="font-label text-xs font-semibold text-on-command-surface">
                      AI Vision Inspection · Lot #{heroLot?.id ?? 1}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 font-mono text-[11px] font-bold text-on-primary tabular-nums">
                    +{metrics?.avg_buyer_savings_pct ?? 35}% Buyer Margin
                  </span>
                </div>

                <div className="relative overflow-hidden rounded-md border border-on-command-surface/15">
                  <img
                    src={getCropImage(heroLot?.crop_name || "Vine Tomato", heroLot?.photo_data_url)}
                    alt={heroLot?.crop_name || "Fresh produce crate under AI inspection"}
                    className="h-60 w-full object-cover"
                  />

                  <div className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-command-panel/90 px-3 py-1 font-mono text-xs text-on-command-panel backdrop-blur-sm tabular-nums border border-primary">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    {heroLot?.quality_grade ?? "Grade A"} ·{" "}
                    {Math.round((heroLot?.ai_confidence ?? 0.91) * 100)}% Conf.
                  </div>

                  <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 font-mono text-xs font-semibold text-on-secondary tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    Shelf Life: {heroLot?.shelf_life_days ?? 4}d
                  </div>

                  <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-DEFAULT border border-on-command-surface/20 bg-command-panel/95 px-3.5 py-2.5 backdrop-blur-sm">
                    <div>
                      <span className="block font-label text-[11px] text-on-command-surface/75">
                        AI Arbitrage Benchmark
                      </span>
                      <span className="font-mono text-sm font-semibold text-on-command-panel tabular-nums">
                        {heroLot?.crop_name ?? "Vine Tomato"}: ₹{heroLot?.price_per_kg ?? 34}/kg vs
                        ₹{heroLot?.mandi_benchmark_per_kg ?? 52} Mandi
                      </span>
                    </div>
                    <TrendingUp className="h-5 w-5 shrink-0 text-primary" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 px-1 font-mono text-xs text-on-command-surface/85 tabular-nums">
                  <span>
                    {heroLot?.quantity_kg ?? 140} {heroLot?.unit ?? "kg"} Live Stock
                  </span>
                  <span className="font-label font-semibold text-primary">
                    {heroLot?.village ?? "Junnar, MH"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Honest Data-Source & Sample Fixture Notice + 4-Metric Strip */}
        {(dataStatus?.has_sample_fixtures || !dataStatus?.agmarknet_live) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-secondary/40 bg-secondary-container/45 px-4 py-2.5 text-xs text-on-surface">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-secondary" />
              <span>
                <strong>Transparency Notice:</strong> Pre-loaded marketplace lots, orders, and APMC
                reference prices shown below are{" "}
                <strong>sample benchmark data</strong> unless tagged with live AGMARKNET/OGD sync.
                Weather telemetry is fetched from <strong>Open-Meteo</strong>.
              </span>
            </div>
            <span className="font-mono text-[11px] font-semibold">
              {dataStatus?.sample_lots_count ?? 6} Sample Lots ·{" "}
              {dataStatus?.verified_orders_count ?? 0} User Orders
            </span>
          </div>
        )}

        <section
          aria-label="Supply chain metrics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <div className="flex items-center justify-between">
              <span className="font-label text-xs font-semibold text-on-surface-variant">
                Verified &amp; Sample Lots
              </span>
              <span className="ks-pulse-dot h-2 w-2 rounded-full bg-primary" />
            </div>
            <p className="font-mono text-2xl font-bold text-on-surface tabular-nums">
              {metrics?.active_lots ?? 0} Lots
            </p>
          </article>

          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <div className="flex items-center justify-between">
              <span className="font-label text-xs font-semibold text-on-surface-variant">
                Avg. Buyer Savings vs Mandi
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-deep" />
            </div>
            <p className="font-mono text-2xl font-bold text-emerald-deep tabular-nums">
              -{metrics?.avg_buyer_savings_pct ?? 0}%
            </p>
          </article>

          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <div className="flex items-center justify-between">
              <span className="font-label text-xs font-semibold text-on-surface-variant">
                Pooled Freight Reduction
              </span>
              <Truck className="h-4 w-4 text-secondary" />
            </div>
            <p className="font-mono text-2xl font-bold text-on-surface tabular-nums">
              -{metrics?.avg_pooled_freight_savings_pct ?? 0}%
            </p>
          </article>

          <article className="ks-card flex flex-col justify-between gap-2 p-5">
            <div className="flex items-center justify-between">
              <span className="font-label text-xs font-semibold text-on-surface-variant">
                Farmer Take-Home
              </span>
              <Wallet className="h-4 w-4 text-emerald-deep" />
            </div>
            <p className="font-mono text-2xl font-bold text-on-surface tabular-nums">
              100% · ₹0 Fee
            </p>
          </article>
        </section>

        {/* 3. How AI Carries the Weight */}
        <section className="flex flex-col gap-5">
          <div>
            <h2 className="font-headline text-3xl font-bold tracking-tight text-on-surface">
              How AI Carries the Weight
            </h2>
            <p className="mt-1 text-base text-on-surface-variant">
              Take the AI out and the supply chain breaks—from photo grading to pooled dispatch.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Card 1 */}
            <article className="ks-card flex flex-col justify-between gap-5 p-6">
              <div className="flex flex-col gap-2.5">
                <div className="grid h-11 w-11 place-items-center rounded-DEFAULT bg-primary-container text-on-primary-container">
                  <Camera className="h-5 w-5" />
                </div>
                <h3 className="font-title text-lg font-bold text-on-surface">1. Vision Grading</h3>
                <p className="text-sm text-on-surface-variant">
                  Multimodal AI inspects ripeness, surface blemishes, and shelf-life days from a
                  single smartphone photo.
                </p>
              </div>
              <div className="flex flex-col gap-2 rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3.5">
                <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                  Automated Grade Classification
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 font-mono text-[11px] font-semibold text-on-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Grade A
                  </span>
                  <span className="rounded-full border border-outline-variant bg-surface-container px-2.5 py-1 font-mono text-[11px] text-on-surface">
                    Grade B
                  </span>
                  <span className="rounded-full bg-secondary-container px-2.5 py-1 font-mono text-[11px] text-on-secondary-container">
                    Grade C · Processing
                  </span>
                </div>
              </div>
            </article>

            {/* Card 2 */}
            <article className="ks-card flex flex-col justify-between gap-5 p-6">
              <div className="flex flex-col gap-2.5">
                <div className="grid h-11 w-11 place-items-center rounded-DEFAULT bg-secondary-container text-on-secondary-container">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <h3 className="font-title text-lg font-bold text-on-surface">
                  2. Spoilage &amp; Mandi Arbitrage
                </h3>
                <p className="text-sm text-on-surface-variant">
                  Combines live Open-Meteo rainfall risk with APMC benchmarks to lock optimal net
                  buyer channels.
                </p>
              </div>
              <div className="flex flex-col gap-2 rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3.5">
                {[
                  { label: "APMC Retail", w: "100%", val: "₹52/kg", color: "bg-secondary" },
                  { label: "Shared B2B", w: "72%", val: "₹38/kg", color: "bg-emerald-deep" },
                  { label: "KrishiSync", w: "64%", val: "₹34/kg", color: "bg-primary" },
                ].map((bar) => (
                  <div key={bar.label} className="flex items-center gap-2">
                    <span className="w-24 shrink-0 font-label text-[11px] font-semibold text-on-surface-variant">
                      {bar.label}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-outline-variant">
                      <div className={`h-full rounded-full ${bar.color}`} style={{ width: bar.w }} />
                    </div>
                    <span className="w-12 text-right font-mono text-[11px] font-semibold tabular-nums">
                      {bar.val}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            {/* Card 3 */}
            <article className="ks-card flex flex-col justify-between gap-5 p-6">
              <div className="flex flex-col gap-2.5">
                <div className="grid h-11 w-11 place-items-center rounded-DEFAULT bg-command-panel text-primary">
                  <RouteIcon className="h-5 w-5" />
                </div>
                <h3 className="font-title text-lg font-bold text-on-surface">
                  3. Milk-Run Route Pooling
                </h3>
                <p className="text-sm text-on-surface-variant">
                  Spatial clustering combines nearby village crates along one highway corridor so
                  smallholders cut freight.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 rounded-DEFAULT border border-outline-variant bg-surface-container-low p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                    {firstRoute?.corridor_name ?? "Nashik → Junnar → Pune"}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-emerald-deep tabular-nums">
                    -{firstRoute?.savings_percent ?? 42}% Freight
                  </span>
                </div>
                <div className="flex items-center px-2">
                  <span className="h-3 w-3 shrink-0 rounded-full border-2 border-surface-container bg-primary" />
                  <div className="h-0.5 flex-1 bg-primary/60" />
                  <span className="h-3 w-3 shrink-0 rounded-full border-2 border-surface-container bg-primary" />
                  <div className="h-0.5 flex-1 bg-command-panel" />
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-command-panel">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  </span>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* 4. Live Market Preview Grid */}
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-headline text-3xl font-bold tracking-tight text-on-surface">
                Live Market Preview
              </h2>
              <p className="mt-1 text-base text-on-surface-variant">
                AI-graded farm lots ready for direct checkout and pooled dispatch.
              </p>
            </div>
            <Link
              to="/market"
              search={{ q: "" }}
              className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container px-4 py-2 font-mono text-xs font-semibold text-on-surface transition-colors hover:border-primary"
            >
              <span className="h-2 w-2 rounded-full bg-primary" />
              See All {listings.length} Live Lots →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {listings.slice(0, 6).map((item) => (
              <ProduceCard key={item.id} item={item} />
            ))}
          </div>
        </section>

        {/* 5. Transparent Business Model Strip */}
        <section className="rounded-xl border border-outline-variant bg-surface-container p-6 card-ambient lg:p-8">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-deep">
                First 100 Customers Wedge · Business Model
              </span>
              <h2 className="mt-2 font-headline text-2xl font-bold text-on-surface">
                Zero listing fee for farmers. Flat 5% fee paid by buyers.
              </h2>
              <p className="mt-2 text-sm text-on-surface-variant">
                We onboard recurring institutional kitchens (restaurants, hostel messes, kiranas)
                along village corridors while farmers keep 100% of their listed farm-gate rate.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              <div className="rounded-lg bg-command-panel p-4 text-on-command-panel">
                <p className="font-label text-xs text-on-command-surface/75">Farmer Fee</p>
                <p className="mt-1 font-mono text-2xl font-bold text-primary tabular-nums">₹0</p>
                <p className="mt-1 text-[11px] text-on-command-surface/75">100% direct payout</p>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4">
                <p className="font-label text-xs text-on-surface-variant">Buyer Platform Fee</p>
                <p className="mt-1 font-mono text-2xl font-bold text-on-surface tabular-nums">5%</p>
                <p className="mt-1 text-[11px] text-on-surface-variant">
                  Covers pooled milk-run + QC
                </p>
              </div>
            </div>
          </div>
        </section>
        {/* 6. Real Pilot Waitlist Capture (DB-backed count, 0 seeded fake signups) */}
        <section
          id="pilot-waitlist"
          className="rounded-xl border border-primary/35 bg-command-panel p-6 text-on-command-panel lg:p-8"
        >
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-5">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/40 bg-command-surface px-3 py-1 font-mono text-xs text-primary-container">
                <UserRound className="h-3.5 w-3.5 text-primary" />
                <span className="tabular-nums">
                  {waitlist?.total_signups ?? 0} Verified Pilot Signups
                </span>
                {waitlist?.latest_signup_at && (
                  <span className="text-on-command-surface/70">
                    · Updated {new Date(waitlist.latest_signup_at).toLocaleDateString("en-IN")}
                  </span>
                )}
              </div>
              <h2 className="font-headline text-2xl font-bold text-on-command-panel">
                Join the Nashik Onion &amp; Farmer Pilot
              </h2>
              <p className="text-sm text-on-command-surface/80">
                Farmers, mandi traders, HoReCa kitchens &amp; FPOs: leave your WhatsApp number to
                test photo grading and pooled pickups on your next harvest lot.
              </p>
            </div>

            <form
              onSubmit={submitWaitlist}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7"
            >
              <input
                required
                value={wlName}
                onChange={(e) => setWlName(e.target.value)}
                placeholder="Your Name (e.g. Ramesh Patil)"
                className="rounded-DEFAULT border border-on-command-surface/20 bg-command-surface px-3.5 py-2.5 text-sm text-on-command-panel placeholder:text-on-command-surface/55 focus:border-primary focus:outline-none"
              />
              <input
                required
                value={wlVillage}
                onChange={(e) => setWlVillage(e.target.value)}
                placeholder="Village / Mandi (e.g. Lasalgaon)"
                className="rounded-DEFAULT border border-on-command-surface/20 bg-command-surface px-3.5 py-2.5 text-sm text-on-command-panel placeholder:text-on-command-surface/55 focus:border-primary focus:outline-none"
              />
              <input
                required
                value={wlPhone}
                onChange={(e) => setWlPhone(e.target.value)}
                placeholder="WhatsApp / Mobile (10 digits)"
                className="rounded-DEFAULT border border-on-command-surface/20 bg-command-surface px-3.5 py-2.5 font-mono text-sm text-on-command-panel placeholder:text-on-command-surface/55 focus:border-primary focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  value={wlCrop}
                  onChange={(e) => setWlCrop(e.target.value)}
                  placeholder="Crop"
                  className="min-w-0 flex-1 rounded-DEFAULT border border-on-command-surface/20 bg-command-surface px-3 py-2.5 text-sm text-on-command-panel placeholder:text-on-command-surface/55 focus:border-primary focus:outline-none"
                />
                <select
                  value={wlRole}
                  onChange={(e) => setWlRole(e.target.value)}
                  className="rounded-DEFAULT border border-on-command-surface/20 bg-command-surface px-3 py-2.5 text-sm text-on-command-panel focus:border-primary focus:outline-none"
                >
                  <option value="Farmer">Farmer</option>
                  <option value="FPO / Aggregator">FPO</option>
                  <option value="Buyer / Kirana">Buyer</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                <button
                  type="submit"
                  disabled={wlMut.isPending}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 font-label text-sm font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {wlMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Register on Pilot Waitlist
                </button>
                {wlMsg && <p className="text-xs font-semibold text-primary">{wlMsg}</p>}
                {wlErr && <p className="text-xs font-semibold text-red-400">{wlErr}</p>}
              </div>
            </form>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
