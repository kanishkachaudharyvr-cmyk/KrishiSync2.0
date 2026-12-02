import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Settings, ShoppingBasket } from "lucide-react";
import { fetchHealth } from "@/lib/api";
import { useCart } from "@/lib/cart-context";
import { useLanguage } from "@/lib/language-context";
import { ui, type LangCode } from "@/lib/languages";

const LANG_PILLS: Array<{ code: LangCode; short: string }> = [
  { code: "en", short: "EN" },
  { code: "hi", short: "हिं" },
  { code: "mr", short: "मरा" },
  { code: "gu", short: "गु" },
];

export function SiteHeader() {
  const { totalItems, setDrawerOpen, setGraderOpen } = useCart();
  const { lang, setLang } = useLanguage();
  const pathname = useRouterState({
    select: (s: { location: { pathname: string } }) => s.location.pathname,
  });

  function scrollToLogistics() {
    window.setTimeout(() => {
      document.getElementById("logistics-corridors")?.scrollIntoView({ behavior: "smooth" });
    }, 120);
  }

  return (
    <header className="sticky top-0 z-40 px-4 pt-3 lg:px-8">
      <div className="mx-auto flex max-w-[1344px] flex-wrap items-center justify-between gap-3 rounded-full border border-outline-variant bg-surface-container/90 px-4 py-2 backdrop-blur-md card-ambient">
        {/* Left: Geometric KrishiSync Mark + Brand + Pill */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 rounded-full pr-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-DEFAULT bg-command-panel">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M5 17C5 10.9249 9.92487 6 16 6H19V9C19 15.0751 14.0751 20 8 20H5V17Z"
                stroke="#10B981"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M5 19L15 9" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
              <circle cx="16.5" cy="7.5" r="1.75" fill="#F59E0B" />
            </svg>
          </div>
          <span className="font-title text-[18px] font-bold tracking-tight text-on-surface">
            KrishiSync
          </span>
          <span className="hidden items-center rounded-full bg-primary-container px-2.5 py-0.5 font-label text-[11px] font-semibold text-on-primary-container sm:inline-flex">
            AI Supply Chain
          </span>
        </Link>

        {/* Center: Segmented Pill Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center rounded-full border border-outline-variant bg-surface-container-low p-1 lg:flex"
        >
          <Link
            to="/"
            className={
              "rounded-full px-4 py-1.5 font-label text-xs font-semibold transition-colors " +
              (pathname === "/"
                ? "bg-surface-container text-on-surface shadow-sm"
                : "text-on-surface-variant hover:text-on-surface")
            }
          >
            {ui(lang, "navOverview")}
          </Link>
          <Link
            to="/market"
            search={{ q: "" }}
            className={
              "rounded-full px-4 py-1.5 font-label text-xs font-semibold transition-colors " +
              (pathname === "/market"
                ? "bg-surface-container text-on-surface shadow-sm"
                : "text-on-surface-variant hover:text-on-surface")
            }
          >
            {ui(lang, "navMarket")}
          </Link>
          <Link
            to="/farmer"
            search={{}}
            className={
              "rounded-full px-4 py-1.5 font-label text-xs font-semibold transition-colors " +
              (pathname === "/farmer"
                ? "bg-surface-container text-on-surface shadow-sm"
                : "text-on-surface-variant hover:text-on-surface")
            }
          >
            {ui(lang, "navCockpit")}
          </Link>
          <Link
            to="/farmer"
            search={{}}
            hash="logistics-corridors"
            onClick={scrollToLogistics}
            className="rounded-full px-4 py-1.5 font-label text-xs font-semibold text-on-surface-variant transition-colors hover:text-on-surface"
          >
            {ui(lang, "navLogistics")}
          </Link>
        </nav>

        {/* Right: Language Pills + List Harvest + Basket */}
        <div className="flex shrink-0 items-center gap-2">
          <div
            role="group"
            aria-label="Language selector"
            className="hidden items-center rounded-full border border-outline-variant bg-surface-container-low p-1 md:flex"
          >
            {LANG_PILLS.map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => setLang(p.code)}
                className={
                  "rounded-full px-2.5 py-1 font-label text-[11px] font-semibold transition-colors " +
                  (lang === p.code
                    ? "bg-command-panel text-on-command-panel shadow-sm"
                    : "bg-transparent text-on-surface-variant hover:text-on-surface")
                }
              >
                {p.short}
              </button>
            ))}
          </div>

          <Link
            to="/settings"
            aria-label="Settings"
            className="grid h-9 w-9 place-items-center rounded-full border border-outline-variant bg-surface-container-low text-on-surface-variant transition-colors hover:border-primary hover:text-on-surface"
          >
            <Settings className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={() => setGraderOpen(true)}
            className="inline-flex items-center justify-center rounded-full bg-command-panel px-3.5 py-2 font-label text-xs font-semibold text-on-command-panel transition-colors hover:bg-command-surface"
          >
            {ui(lang, "listHarvest")}
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-3.5 py-2 font-label text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
          >
            <ShoppingBasket className="h-4 w-4" />
            <span className="font-mono tabular-nums">
              {ui(lang, "basket")} · {totalItems}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Compact Navigation Pills */}
      <nav className="mx-auto mt-2 flex max-w-[1344px] items-center justify-center gap-1.5 overflow-x-auto lg:hidden">
        {[
          { to: "/" as const, label: ui(lang, "navOverview") },
          { to: "/market" as const, label: ui(lang, "navMarket") },
          { to: "/farmer" as const, label: ui(lang, "navCockpit") },
          { to: "/settings" as const, label: "Settings" },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={
              "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold " +
              (pathname === item.to
                ? "border-primary bg-command-panel text-on-command-panel"
                : "border-outline-variant bg-surface-container text-on-surface-variant")
            }
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    staleTime: 60_000,
  });

  const caps = health?.ai_capabilities;
  const persistentDb = health?.persistence_mode === "postgresql-persistent";

  return (
    <footer className="mt-8 border-t border-outline-variant bg-surface-container/60 py-8">
      <div className="mx-auto flex max-w-[1344px] flex-col gap-4 px-4 text-xs text-on-surface-variant lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="font-medium text-on-surface">
            KrishiSync 2.0 — Photo Quality Grading, Net Mandi &amp; Weather Arbitrage, and Milk-Run
            Route Pooling.
          </p>
          <p className="font-mono tabular-nums">
            Farmers pay ₹0 · Buyers pay transparent 5% pooled-logistics &amp; platform fee.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4 text-[11px]">
          <p>
            <strong className="text-on-surface">AI &amp; Data Disclosure:</strong>{" "}
            {caps?.gemini_vision_and_llm
              ? "Gemini 2.5 Flash Vision/NLP (Live)"
              : "Gemini 2.5 Flash configured with Pillow+NumPy HSV CV fallback"}{" "}
            ·{" "}
            {caps?.sarvam_stt_and_tts
              ? "Sarvam saaras:v3 / bulbul:v2 (Live)"
              : "Sarvam saaras:v3 / bulbul:v2 + Browser Web Speech fallback"}{" "}
            · Open-Meteo 72h Weather ·{" "}
            {caps?.agmarknet_live_api
              ? "AGMARKNET OGD Live API"
              : "APMC Reference Benchmarks (Sample Data)"}
          </p>
          <span className="rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 font-mono text-[10px]">
            DB: {persistentDb ? "PostgreSQL (Persistent)" : "SQLite Sample Sandbox"} · v2.0 upgrade
            over 1.0
          </span>
        </div>
      </div>
    </footer>
  );
}
