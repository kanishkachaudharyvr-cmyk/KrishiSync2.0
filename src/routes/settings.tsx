import { createRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Route as RootRoute } from "./__root";
import { useState } from "react";
import {
  Activity,
  Check,
  CheckCircle2,
  Languages,
  Loader2,
  ShoppingBasket,
  Sprout,
  UserRound,
} from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { useRole } from "@/lib/role-context";
import { useLanguage } from "@/lib/language-context";
import { languages } from "@/lib/languages";
import { fetchHealth, registerFarmerApi } from "@/lib/api";

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/settings",
  component: SettingsPage,
});

const field =
  "mt-1.5 w-full rounded-DEFAULT border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none focus:border-primary";

const BUYER_TYPES = [
  "Household",
  "Restaurant / HoReCa",
  "Kirana Store",
  "Hostel / Co-op",
] as const;

const STATES = [
  "Maharashtra",
  "Madhya Pradesh",
  "Gujarat",
  "Uttar Pradesh",
  "Karnataka",
  "Rajasthan",
  "Delhi",
];

function SettingsPage() {
  const { role, setRole, customer, setCustomer, farmer, setFarmer } = useRole();
  const { lang, setLang, auto, setAuto } = useLanguage();
  const queryClient = useQueryClient();

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
  });

  async function savePreferences() {
    setErrMsg("");
    setSavedMsg("");
    if (role === "farmer") {
      setSaving(true);
      try {
        const res = await registerFarmerApi({
          phone_number: farmer.phone || "9876500001",
          full_name: farmer.name || "Ramesh Patil",
          village: farmer.village || "Nashik, MH",
          state: farmer.state || "Maharashtra",
          preferred_language: lang,
          land_size_acres: parseFloat(farmer.farmSize) || 4.0,
          payout_upi: farmer.payoutUpi || "farmer@upi",
        });
        setFarmer({
          id: res.profile.id,
          name: res.profile.full_name,
          village: res.profile.village,
          state: res.profile.state,
          phone: res.profile.phone_number,
          payoutUpi: res.profile.payout_upi,
        });
        await queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
        setSavedMsg(`Synced Farmer Profile #${res.profile.id} to database`);
      } catch (err) {
        setErrMsg(err instanceof Error ? err.message : "Could not sync farmer profile");
      } finally {
        setSaving(false);
      }
    } else {
      setSavedMsg("Buyer preferences saved on this device");
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-8 lg:px-8">
        <div>
          <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface">
            Profile Sync &amp; System Diagnostics
          </h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Switch between Buyer and Farmer workspaces, onboard your farm profile to the live DB,
            and inspect AI service readiness.
          </p>
        </div>

        <section className="rounded-lg border border-outline-variant bg-surface-container p-6 card-ambient">
          <h2 className="flex items-center gap-2 font-title text-lg font-bold text-on-surface">
            <UserRound className="h-5 w-5 text-emerald-deep" /> Active Workspace Role
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                [
                  "customer",
                  "Buyer / HoReCa / Household",
                  "Browse AI-graded lots & checkout",
                  ShoppingBasket,
                ],
                [
                  "farmer",
                  "Farmer / FPO",
                  "Grade produce with AI, list lots, pool pickups",
                  Sprout,
                ],
              ] as const
            ).map(([value, label, desc, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setRole(value)}
                className={
                  "flex items-start gap-3 rounded-lg border p-4 text-left transition-colors " +
                  (role === value
                    ? "border-primary bg-primary-container/40"
                    : "border-outline-variant bg-surface-container-low hover:border-primary")
                }
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-deep" />
                <span className="min-w-0">
                  <span className="block font-title text-sm font-bold text-on-surface">
                    {label}
                  </span>
                  <span className="block text-xs text-on-surface-variant">{desc}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-outline-variant bg-surface-container p-6 card-ambient">
          <h2 className="flex items-center gap-2 font-title text-lg font-bold text-on-surface">
            <Languages className="h-5 w-5 text-emerald-deep" /> App &amp; Voice Language
          </h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-4">
            {languages.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                className={
                  "flex items-center justify-between gap-2 rounded-DEFAULT border px-3 py-2 text-sm transition-colors " +
                  (lang === l.code
                    ? "border-primary bg-command-panel text-on-command-panel"
                    : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface")
                }
              >
                <span className="truncate font-semibold">
                  {l.native} <span className="text-xs opacity-75">· {l.label}</span>
                </span>
                {lang === l.code && <Check className="h-4 w-4 shrink-0 text-primary" />}
              </button>
            ))}
          </div>
          <label className="mt-4 flex items-center gap-2 text-xs text-on-surface-variant">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => setAuto(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Let Bharat Voice Co-Pilot auto-detect spoken language
          </label>
        </section>

        {role === "customer" ? (
          <section className="rounded-lg border border-outline-variant bg-surface-container p-6 card-ambient">
            <h2 className="font-title text-lg font-bold text-on-surface">Buyer Settings</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Buyer / Business Name
                <input
                  className={field}
                  value={customer.name}
                  onChange={(e) => setCustomer({ name: e.target.value })}
                />
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Buyer Segment
                <select
                  className={field}
                  value={customer.buyerType}
                  onChange={(e) =>
                    setCustomer({ buyerType: e.target.value as (typeof BUYER_TYPES)[number] })
                  }
                >
                  {BUYER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Phone
                <input
                  className={field}
                  value={customer.phone}
                  onChange={(e) => setCustomer({ phone: e.target.value })}
                />
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Preferred delivery slot
                <select
                  className={field}
                  value={customer.deliverySlot}
                  onChange={(e) => setCustomer({ deliverySlot: e.target.value })}
                >
                  <option>Morning (7–10 am)</option>
                  <option>Afternoon (12–3 pm)</option>
                  <option>Evening (5–8 pm)</option>
                </select>
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant sm:col-span-2">
                Delivery address
                <input
                  className={field}
                  value={customer.address}
                  onChange={(e) => setCustomer({ address: e.target.value })}
                />
              </label>
            </div>
          </section>
        ) : (
          <section className="rounded-lg border border-outline-variant bg-surface-container p-6 card-ambient">
            <h2 className="font-title text-lg font-bold text-on-surface">
              Farmer Profile (Synced · DB ID #{farmer.id})
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Farmer name
                <input
                  className={field}
                  value={farmer.name}
                  onChange={(e) => setFarmer({ name: e.target.value })}
                />
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Phone number (used for DB sync)
                <input
                  className={field}
                  value={farmer.phone}
                  onChange={(e) => setFarmer({ phone: e.target.value })}
                />
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Village / district
                <input
                  className={field}
                  value={farmer.village}
                  onChange={(e) => setFarmer({ village: e.target.value })}
                />
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                State
                <select
                  className={field}
                  value={farmer.state}
                  onChange={(e) => setFarmer({ state: e.target.value })}
                >
                  {STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Farm size (acres)
                <input
                  className={field}
                  value={farmer.farmSize}
                  onChange={(e) => setFarmer({ farmSize: e.target.value })}
                />
              </label>
              <label className="font-label text-xs font-semibold text-on-surface-variant">
                Payout UPI ID
                <input
                  className={field}
                  value={farmer.payoutUpi}
                  onChange={(e) => setFarmer({ payoutUpi: e.target.value })}
                />
              </label>
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void savePreferences()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 font-label text-sm font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {role === "farmer" ? "Save & Sync Farmer to DB" : "Save preferences"}
          </button>
          {savedMsg && (
            <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-deep">
              <Check className="h-4 w-4" /> {savedMsg}
            </span>
          )}
          {errMsg && <span className="text-sm font-semibold text-red-600">{errMsg}</span>}
        </div>

        {/* Live AI & Infrastructure Readiness */}
        {health && (
          <section className="rounded-lg border border-command-surface bg-command-panel p-6 text-on-command-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-title text-lg font-bold">
                <Activity className="h-5 w-5 text-primary" /> Live AI &amp; Infrastructure Readiness
              </h2>
              <span className="rounded-full bg-command-surface px-3 py-1 font-mono text-xs text-primary-container">
                {health.persistence_mode}
              </span>
            </div>

            <div className="mt-4 grid gap-2.5 text-xs sm:grid-cols-2">
              {[
                ["Gemini 2.5 Flash Vision & Intent", health.ai_capabilities.gemini_vision_and_llm],
                ["Local CV Pixel Inspector Fallback", health.ai_capabilities.local_cv_vision_fallback],
                ["Sarvam AI Regional STT & TTS", health.ai_capabilities.sarvam_stt_and_tts],
                ["Open-Meteo Live Weather API", health.ai_capabilities.open_meteo_live_weather],
                ["Agmarknet Live API", health.ai_capabilities.agmarknet_live_api],
              ].map(([label, active]) => (
                <div
                  key={String(label)}
                  className="flex items-center justify-between rounded-DEFAULT border border-on-command-surface/15 bg-command-surface px-3.5 py-2.5"
                >
                  <span className="text-on-command-surface/90">{label}</span>
                  <span
                    className={
                      active
                        ? "inline-flex items-center gap-1 font-mono font-semibold text-primary"
                        : "font-mono text-on-command-surface/60"
                    }
                  >
                    {active ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Active
                      </>
                    ) : (
                      "Fallback mode"
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
