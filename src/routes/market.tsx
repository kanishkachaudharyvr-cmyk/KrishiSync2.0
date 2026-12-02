import { createRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Route as RootRoute } from "./__root";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Mic, Search } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ProduceCard } from "@/components/produce-card";
import { fetchDashboard } from "@/lib/api";
import { useRole } from "@/lib/role-context";
import { useLanguage } from "@/lib/language-context";
import { ui } from "@/lib/languages";

const categories = ["All", "Vegetables", "Fruits", "Grains", "Dairy"] as const;
const grades = ["All", "Grade A", "Grade B", "Grade C"] as const;

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/market",
  validateSearch: (search: Record<string, unknown>): { q: string; intent?: "buy" | undefined } => ({
    q: typeof search["q"] === "string" ? (search["q"] as string) : "",
    ...(search["intent"] === "buy" ? { intent: "buy" as const } : {}),
  }),
  component: Market,
});

function Market() {
  const { q: initialQ, intent } = Route.useSearch();
  const { farmer, customer } = useRole();
  const { lang } = useLanguage();
  const [cat, setCat] = useState<(typeof categories)[number]>("All");
  const [grade, setGrade] = useState<(typeof grades)[number]>("All");
  const [segment, setSegment] = useState<"all" | "horeca" | "organic">(
    customer.organicOnly ? "organic" : "all",
  );
  const [q, setQ] = useState(initialQ);

  useEffect(() => {
    setQ(initialQ);
  }, [initialQ]);

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-data", farmer.id],
    queryFn: () => fetchDashboard(farmer.id),
  });

  const listings = useMemo(() => data?.marketplace_listings ?? [], [data?.marketplace_listings]);

  const list = useMemo(
    () =>
      listings.filter((p) => {
        if (cat !== "All" && p.category !== cat) return false;
        if (grade !== "All" && p.quality_grade !== grade) return false;
        if (segment === "organic" && !p.organic) return false;
        if (segment === "horeca" && p.quantity_kg < 80) return false;
        if (q.trim() !== "") {
          const hay =
            `${p.crop_name} ${p.local_name} ${p.farmer_name} ${p.village} ${p.category}`.toLowerCase();
          return hay.includes(q.trim().toLowerCase());
        }
        return true;
      }),
    [listings, cat, grade, segment, q],
  );

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-[1344px] flex-1 flex-col gap-5 px-4 py-6 lg:px-8">
        {/* Header + Segment Pills */}
        <section className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface">
              {ui(lang, "marketTitle")}
            </h1>
            <span className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container px-3 py-1 font-mono text-xs text-on-surface-variant">
              <span className="ks-pulse-dot h-2 w-2 rounded-full bg-primary" />
              Synced with Farm Desk
            </span>
          </div>

          <div
            role="group"
            aria-label="Buyer segment filter"
            className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container-low p-1"
          >
            {(
              [
                ["all", "All Buyers"],
                ["horeca", "HoReCa Bulk (80kg+)"],
                ["organic", "Organic Only"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSegment(key)}
                className={
                  "rounded-full px-3.5 py-1.5 font-label text-xs font-semibold transition-colors " +
                  (segment === key
                    ? "bg-surface-container text-on-surface shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface")
                }
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {intent === "buy" && q.trim() !== "" && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary-container/50 px-4 py-3 text-sm text-on-primary-container">
            <Mic className="h-4 w-4 shrink-0 text-emerald-deep" />
            <span>
              Voice search for <strong>{q}</strong> — {list.length}{" "}
              {list.length === 1 ? "lot" : "lots"} ready for basket checkout.
            </span>
          </div>
        )}

        {/* Unified Search + Filter Bar */}
        <section className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface-container p-4 card-ambient">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search crop, village, or farmer..."
              className="w-full rounded-full border border-outline-variant bg-surface-container-low py-2.5 pl-11 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={
                    "rounded-full px-3.5 py-1.5 font-label text-xs font-semibold transition-colors " +
                    (cat === c
                      ? "bg-command-panel text-on-command-panel"
                      : "bg-surface-container-low text-on-surface-variant hover:text-on-surface")
                  }
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {grades.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  className={
                    "rounded-full border px-3 py-1 font-label text-[11px] font-semibold transition-colors " +
                    (grade === g
                      ? "border-primary/40 bg-primary-container text-on-primary-container"
                      : "border-outline-variant bg-surface-container text-on-surface-variant hover:border-primary")
                  }
                >
                  {g === "All" ? "All Grades" : g}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-on-surface-variant">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Loading live farm lots...
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {list.map((item) => (
              <ProduceCard key={item.id} item={item} />
            ))}
          </section>
        )}

        {!isLoading && list.length === 0 && (
          <p className="py-16 text-center text-sm text-on-surface-variant">
            No lots match your current filter. Clear search or list a new lot via List Harvest.
          </p>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
