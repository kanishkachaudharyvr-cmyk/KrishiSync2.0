import { createRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Route as RootRoute } from "./__root";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Mic, Search } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ProduceCard } from "@/components/produce-card";
import { fetchDashboard } from "@/lib/api";
import { useRole } from "@/lib/role-context";

const categories = ["All", "Vegetables", "Fruits", "Grains", "Dairy"] as const;
const grades = ["All", "Grade A", "Grade B", "Grade C"] as const;

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/market",
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search["q"] === "string" ? (search["q"] as string) : "",
    intent: search["intent"] === "buy" ? ("buy" as const) : undefined,
  }),
  component: Market,
});

function Market() {
  const { q: initialQ, intent } = Route.useSearch();
  const { farmer, customer } = useRole();
  const [cat, setCat] = useState<(typeof categories)[number]>("All");
  const [grade, setGrade] = useState<(typeof grades)[number]>("All");
  const [organicOnly, setOrganicOnly] = useState(customer.organicOnly);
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
        if (organicOnly && !p.organic) return false;
        if (q.trim() !== "") {
          const hay = `${p.crop_name} ${p.local_name} ${p.farmer_name} ${p.village} ${p.category}`.toLowerCase();
          return hay.includes(q.trim().toLowerCase());
        }
        return true;
      }),
    [listings, cat, grade, organicOnly, q],
  );

  return (
    <div className="min-h-screen field-bg">
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl">Live AI-Graded Market</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Every lot below is live from the database, verified with AI quality grading,
              shelf-life estimate, and village origin.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={organicOnly}
              onChange={(e) => setOrganicOnly(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Organic only
          </label>
        </div>

        {intent === "buy" && q.trim() !== "" && (
          <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-primary/40 bg-accent px-4 py-3 text-sm text-accent-foreground">
            <Mic className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Voice search for <strong>{q}</strong> — {list.length}{" "}
              {list.length === 1 ? "lot" : "lots"} available right now.
            </span>
          </div>
        )}

        <div className="mt-7 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div className="relative min-w-0">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search crop, farmer or village…"
              className="w-full rounded-full border border-border bg-card py-3 pl-11 pr-4 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={
                  "rounded-full border px-4 py-2 text-sm transition-colors " +
                  (cat === c
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground")
                }
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            AI Grade:
          </span>
          {grades.map((g) => (
            <button
              key={g}
              onClick={() => setGrade(g)}
              className={
                "rounded-full border px-3 py-1 text-xs transition-colors " +
                (grade === g
                  ? "border-primary bg-secondary font-medium text-secondary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground")
              }
            >
              {g}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="mt-16 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Loading live farm lots...
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((item) => (
              <ProduceCard key={item.id} item={item} />
            ))}
          </div>
        )}

        {!isLoading && list.length === 0 && (
          <p className="mt-16 text-center text-muted-foreground">
            No lots match that filter. Clear search or list a new lot from Farmer Desk.
          </p>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
