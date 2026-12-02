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
  "mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30";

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
    <div className="min-h-screen field-bg">
      <SiteHeader />

      <main className="mx-auto max-w-4xl px-5 pb-20 pt-10">
        <h1 className="text-4xl">Settings & Profile Sync</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Switch between Buyer and Farmer views, onboard your farm profile to the live database,
          and pick your regional voice language.
        </p>

        <section className="bento-tile mt-7 p-6">
          <h2 className="flex items-center gap-2 text-xl">
            <UserRound className="h-5 w-5 text-primary" /> I am using KrishiSync as
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                ["customer", "Buyer / HoReCa / Household", "Browse AI-graded lots & checkout", ShoppingBasket],
                ["farmer", "Farmer / FPO", "Grade produce with AI, list lots, pool pickups", Sprout],
              ] as const
            ).map(([value, label, desc, Icon]) => (
              <button
                key={value}
                onClick={() => setRole(value)}
                className={
                  "flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors " +
                  (role === value
                    ? "border-primary bg-accent"
                    : "border-border bg-card hover:border-primary/50")
                }
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{label}</span>
                  <span className="block text-xs text-muted-foreground">{desc}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="bento-tile mt-4 p-6">
          <h2 className="flex items-center gap-2 text-xl">
            <Languages className="h-5 w-5 text-primary" /> App & Voice Language
          </h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-4">
            {languages.map((l) => (
              <button
                key={l.code}
                onClick={() => setLang(l.code)}
                className={
                  "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition-colors " +
                  (lang === l.code
                    ? "border-primary bg-accent text-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground")
                }
              >
                <span className="truncate">
                  {l.native} <span className="text-xs text-muted-foreground">· {l.label}</span>
                </span>
                {lang === l.code && <Check className="h-4 w-4 shrink-0 text-primary" />}
              </button>
            ))}
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => setAuto(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Let the voice assistant auto-detect the language I speak
          </label>
        </section>

        {role === "customer" ? (
          <section className="bento-tile mt-4 p-6">
            <h2 className="text-xl">Buyer Settings</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm">
                Buyer / Business Name
                <input
                  className={field}
                  value={customer.name}
                  onChange={(e) => setCustomer({ name: e.target.value })}
                />
              </label>
              <label className="text-sm">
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
              <label className="text-sm">
                Phone
                <input
                  className={field}
                  value={customer.phone}
                  onChange={(e) => setCustomer({ phone: e.target.value })}
                />
              </label>
              <label className="text-sm">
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
              <label className="text-sm sm:col-span-2">
                Delivery address
                <input
                  className={field}
                  value={customer.address}
                  onChange={(e) => setCustomer({ address: e.target.value })}
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={customer.organicOnly}
                  onChange={(e) => setCustomer({ organicOnly: e.target.checked })}
                />
                Filter organic lots by default
              </label>
            </div>
          </section>
        ) : (
          <section className="bento-tile mt-4 p-6">
            <h2 className="text-xl">Farmer Profile (Synced with Database · ID #{farmer.id})</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm">
                Farmer name
                <input
                  className={field}
                  value={farmer.name}
                  onChange={(e) => setFarmer({ name: e.target.value })}
                />
              </label>
              <label className="text-sm">
                Phone number (used for DB sync)
                <input
                  className={field}
                  value={farmer.phone}
                  onChange={(e) => setFarmer({ phone: e.target.value })}
                />
              </label>
              <label className="text-sm">
                Village / district
                <input
                  className={field}
                  value={farmer.village}
                  onChange={(e) => setFarmer({ village: e.target.value })}
                />
              </label>
              <label className="text-sm">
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
              <label className="text-sm">
                Farm size (acres)
                <input
                  className={field}
                  value={farmer.farmSize}
                  onChange={(e) => setFarmer({ farmSize: e.target.value })}
                />
              </label>
              <label className="text-sm">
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

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            onClick={() => void savePreferences()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {role === "farmer" ? "Save & Sync Farmer to DB" : "Save preferences"}
          </button>
          {savedMsg && (
            <span className="flex items-center gap-1.5 text-sm text-primary">
              <Check className="h-4 w-4" /> {savedMsg}
            </span>
          )}
          {errMsg && <span className="text-sm text-red-600">{errMsg}</span>}
        </div>

        {/* Live Backend & AI Readiness Diagnostics */}
        {health && (
          <section className="bento-tile mt-6 p-6">
            <h2 className="flex items-center gap-2 text-lg">
              <Activity className="h-5 w-5 text-primary" /> Live AI & Infrastructure Readiness
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Persistence mode: <strong>{health.persistence_mode}</strong>
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
              {[
                ["Gemini 2.5 Flash Vision & Intent", health.ai_capabilities.gemini_vision_and_llm],
                ["Local CV Pixel Inspector Fallback", health.ai_capabilities.local_cv_vision_fallback],
                ["Sarvam AI Regional STT & TTS", health.ai_capabilities.sarvam_stt_and_tts],
                ["Open-Meteo Live Weather API", health.ai_capabilities.open_meteo_live_weather],
                ["Agmarknet Live API", health.ai_capabilities.agmarknet_live_api],
              ].map(([label, active]) => (
                <div
                  key={String(label)}
                  className="flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2"
                >
                  <span>{label}</span>
                  <span
                    className={
                      active
                        ? "inline-flex items-center gap-1 font-medium text-emerald-700"
                        : "text-muted-foreground"
                    }
                  >
                    {active ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Active
                      </>
                    ) : (
                      "Fallback mode (add key in .env)"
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
