import { createRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Route as RootRoute } from "./__root";
import { ArrowRight, Banknote, Camera, CloudRain, Route as RouteIcon, ShieldCheck, Truck } from "lucide-react";
import heroFarm from "@/assets/hero-farm.jpg";
import produceBasket from "@/assets/produce-basket.jpg";
import delivery from "@/assets/delivery.jpg";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ProduceCard } from "@/components/produce-card";
import { fetchDashboard } from "@/lib/api";
import { useRole } from "@/lib/role-context";

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/",
  component: Home,
});

function Home() {
  const { farmer } = useRole();
  const { data } = useQuery({
    queryKey: ["dashboard-data", farmer.id],
    queryFn: () => fetchDashboard(farmer.id),
  });

  const listings = data?.marketplace_listings ?? [];
  const metrics = data?.platform_metrics;

  return (
    <div className="min-h-screen field-bg">
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="grid gap-4 pt-8 md:grid-cols-3 md:grid-rows-[auto_auto]">
          <div className="bento-tile relative md:col-span-2 md:row-span-2">
            <img
              src={heroFarm}
              alt="Farmer tending rows of leafy greens at sunrise"
              width={1600}
              height={1104}
              className="h-64 w-full object-cover md:h-full md:min-h-[26rem]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-foreground/85 via-foreground/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 md:p-9">
              <p className="text-xs uppercase tracking-[0.2em] text-primary-foreground/80">
                खेत से सीधे घर और किचन तक · AI-Verified Supply Chain
              </p>
              <h1 className="mt-3 max-w-xl font-display text-4xl leading-[1.05] text-primary-foreground md:text-5xl">
                Snap & speak in any Indian language. AI grades, prices & pools your harvest.
              </h1>
              <p className="mt-4 max-w-lg text-sm text-primary-foreground/85">
                KrishiSync replaces opaque APMC mandi commissions with AI vision quality grading,
                live weather-aware mandi arbitrage, and shared rural milk-run pickups.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/market"
                  search={{ q: "" }}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-transform hover:translate-x-0.5"
                >
                  Browse Live Harvest
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/farmer"
                  search={{}}
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/15 px-5 py-3 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                >
                  Open Farmer AI Desk
                </Link>
              </div>
            </div>
          </div>

          <div className="bento-tile p-6">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Live Platform Snapshot
            </p>
            <p className="mt-3 font-display text-4xl text-primary">
              {metrics ? `${metrics.avg_buyer_savings_pct}%` : "—"}
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              average buyer savings vs. traditional mandi-retail benchmark across{" "}
              <strong className="text-foreground">{metrics?.active_lots ?? 0}</strong> active DB lots.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs">
              <div>
                <p className="font-display text-xl text-foreground">{metrics?.active_farmers ?? 0}</p>
                <p className="text-muted-foreground">Onboarded farmers</p>
              </div>
              <div>
                <p className="font-display text-xl text-foreground">{metrics?.total_orders ?? 0}</p>
                <p className="text-muted-foreground">Live orders placed</p>
              </div>
            </div>
          </div>

          <div className="bento-tile relative">
            <img
              src={produceBasket}
              alt="Basket of freshly harvested vegetables"
              width={1024}
              height={1024}
              loading="lazy"
              className="h-40 w-full object-cover"
            />
            <div className="p-5">
              <p className="font-display text-lg">Transparent Unit Economics</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Farmers keep <strong>100%</strong> of their listed price. B2B & household buyers pay a
                flat <strong>5%</strong> pooled-freight & platform fee.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Camera,
              title: "1. Multimodal AI Crop Grading",
              body: "Farmer uploads a photo and speaks in Hindi, Marathi or Gujarati. Vision AI grades quality (A/B/C), predicts shelf-life days, and suggests fair pricing.",
            },
            {
              icon: CloudRain,
              title: "2. Live Weather & Mandi Arbitrage",
              body: "Combines live Open-Meteo rainfall risk with APMC rates to recommend whether to sell to HoReCa B2B, direct basket, or local mandi—net of freight.",
            },
            {
              icon: RouteIcon,
              title: "3. Shared Milk-Run Route Pooling",
              body: `Clusters nearby farms into shared pickup corridors, cutting per-kg freight by ${
                metrics?.avg_pooled_freight_savings_pct ?? 45
              }% vs. solo tempo trips.`,
            },
          ].map((f) => (
            <div key={f.title} className="bento-tile p-6">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                <f.icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-xl">{f.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </section>

        <section className="mt-14">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            <div className="min-w-0">
              <h2 className="text-3xl">Live AI-graded harvest</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Real-time inventory directly from the KrishiSync database — click Add to test live
                checkout.
              </p>
            </div>
            <Link
              to="/market"
              search={{ q: "" }}
              className="shrink-0 text-sm font-medium text-primary hover:underline"
            >
              See all ({listings.length})
            </Link>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.slice(0, 6).map((item) => (
              <ProduceCard key={item.id} item={item} />
            ))}
          </div>
        </section>

        <section className="mt-14 grid gap-4 md:grid-cols-3">
          <div className="bento-tile relative md:col-span-2">
            <img
              src={delivery}
              alt="Crates of produce loaded into a shared delivery van"
              width={1200}
              height={800}
              loading="lazy"
              className="h-56 w-full object-cover md:h-full"
            />
          </div>
          <div className="bento-tile flex flex-col justify-center p-7">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-primary">
              <ShieldCheck className="h-4 w-4" /> Built for Bharat & B2B Buyers
            </div>
            <h2 className="mt-3 text-2xl">First 100 Customers Wedge</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              We aggregate Nashik–Pune–Mumbai village lots for recurring B2B kitchens (restaurants,
              hostel messes, kiranas) before scaling household baskets.
            </p>
            <div className="mt-4 space-y-1.5 text-xs text-muted-foreground">
              <p className="flex items-center gap-1.5">
                <Banknote className="h-3.5 w-3.5 text-primary" /> ₹0 listing fee for farmers
              </p>
              <p className="flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-primary" /> 5% buyer platform & pooled-freight fee
              </p>
            </div>
            <Link
              to="/farmer"
              search={{ action: "list" }}
              className="mt-5 inline-flex items-center gap-2 self-start rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Grade & List a Lot
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
