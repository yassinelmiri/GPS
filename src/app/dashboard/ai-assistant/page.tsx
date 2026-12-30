"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BrainCircuit, RefreshCw, LoaderCircle, Fuel, Activity, Gauge, Wrench, Wallet, TrendingUp, AlertTriangle, CheckCircle2, Lightbulb, CalendarClock, CarFront, Users, Sparkles } from "lucide-react";

type Insight = { id: string; category: string; title: string; description: string; recommendation: string; severity: "critical" | "warning" | "info" | "success"; metric?: string; vehicle?: string };
type Data = {
  generated_at: string; period_days: number;
  summary: { vehicles: number; trips: number; fuel_logs: number; speeding_alerts: number };
  consumption: { vehicle_id: string; registration: string; liters: number; distance_km: number; l_per_100km: number | null; refuels: number }[];
  speeding_drivers: { id: string; name: string; count: number; vehicles: string[] }[];
  monthly_costs: { month: string; fuel: number; maintenance: number; total: number }[];
  insights: Insight[]; recommendations: string[]; limitations: string[];
};

const categoryMeta: Record<string, { label: string; icon: typeof Fuel }> = {
  fuel: { label: "Carburant", icon: Fuel },
  usage: { label: "Utilisation", icon: Activity },
  drivers: { label: "Conducteurs", icon: Gauge },
  maintenance: { label: "Maintenance", icon: Wrench },
  costs: { label: "Dépenses", icon: Wallet },
};
const severityMeta = {
  critical: { label: "Prioritaire", className: "border-red-500/30 bg-red-500/10 text-red-300", icon: AlertTriangle },
  warning: { label: "À surveiller", className: "border-amber-500/30 bg-amber-500/10 text-amber-300", icon: AlertTriangle },
  info: { label: "Information", className: "border-sky-500/30 bg-sky-500/10 text-sky-300", icon: Activity },
  success: { label: "Bon indicateur", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300", icon: CheckCircle2 },
};

export default function FleetAssistantPage() {
  const [data, setData] = useState<Data | null>(null);
  const [period, setPeriod] = useState<30 | 90>(30);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async (nextPeriod = period) => {
    setError("");
    setRefreshing(true);
    try {
      const response = await fetch("/api/ai/fleet?period=" + nextPeriod, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de générer l'analyse.");
      setData(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Erreur d'analyse.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period]);
  useEffect(() => { void load(period); }, [period, load]);

  const maxCost = useMemo(() => Math.max(1, ...(data?.monthly_costs ?? []).map(item => item.total)), [data]);
  const formatMoney = (value: number) => new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD", maximumFractionDigits: 0 }).format(value);
  const monthLabel = (value: string) => new Date(value + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });

  return <main className="min-h-screen p-4 sm:p-6 xl:p-8">
    <div className="mx-auto max-w-[1500px] space-y-6">
      <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white"><ArrowLeft size={16}/> Tableau de bord</Link>
      <header className="relative overflow-hidden rounded-3xl border border-red-500/20 bg-gradient-to-br from-[#25151b] via-[#171c2b] to-[#101827] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-red-500/10 blur-3xl"/>
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-3xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-red-400/20 bg-red-400/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[.18em] text-red-300"><Sparkles size={14}/> TRaksYLA Intelligence</div>
            <h2 className="flex items-center gap-3 text-2xl font-black text-white sm:text-3xl"><BrainCircuit className="text-red-400" size={32}/> Fleet AI Assistant</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Analyse automatique des données réelles de votre flotte : carburant, trajets, conducteurs, maintenance et dépenses.</p>
          </div>
          <button type="button" onClick={() => void load(period)} disabled={refreshing} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-bold text-white hover:bg-white/15 disabled:opacity-50"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""}/> Actualiser l'analyse</button>
        </div>
        <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
          <div className="flex items-center gap-2 text-xs text-slate-400"><span className="h-2 w-2 rounded-full bg-emerald-400"/> Analyse basée sur les données de votre entreprise</div>
          <div className="inline-flex rounded-xl border border-white/10 bg-black/20 p-1">
            {[30, 90].map(value => <button key={value} type="button" onClick={() => setPeriod(value as 30 | 90)} className={"rounded-lg px-4 py-2 text-xs font-bold transition " + (period === value ? "bg-red-500 text-white" : "text-slate-400 hover:text-white")}>{value} jours</button>)}
          </div>
        </div>
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}
      {loading ? <div className="fleet-card rounded-2xl border p-16 text-center text-slate-400"><LoaderCircle className="mx-auto mb-3 animate-spin" size={28}/>Analyse des données de votre flotte…</div> : data && <>
        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            { label: "Véhicules analysés", value: data.summary.vehicles, icon: CarFront },
            { label: "Trajets analysés", value: data.summary.trips, icon: Activity },
            { label: "Ravitaillements", value: data.summary.fuel_logs, icon: Fuel },
            { label: "Alertes de vitesse", value: data.summary.speeding_alerts, icon: Gauge },
          ].map(item => <article key={item.label} className="fleet-card rounded-2xl border p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-400">{item.label}</span><item.icon className="text-red-400" size={19}/></div><p className="mt-3 text-2xl font-black text-white">{item.value}</p></article>)}
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="text-lg font-extrabold text-white">Diagnostic intelligent</h3><p className="mt-1 text-xs text-slate-400">Constats, alertes et recommandations générés à partir de vos données.</p></div><span className="rounded-full border border-white/10 px-3 py-1 text-[11px] text-slate-400">{data.insights.length} analyses</span></div>
          <div className="grid gap-3 lg:grid-cols-2">
            {data.insights.map(insight => {
              const category = categoryMeta[insight.category] ?? categoryMeta.usage;
              const Icon = category.icon;
              const severity = severityMeta[insight.severity];
              const StatusIcon = severity.icon;
              return <article key={insight.id} className="fleet-card rounded-2xl border p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-red-500/10 p-3 text-red-400"><Icon size={20}/></span><div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-slate-500">{category.label}</p><h4 className="mt-1 font-extrabold text-white">{insight.title}</h4></div></div>{insight.metric && <span className="shrink-0 rounded-lg bg-white/[.06] px-2.5 py-1.5 text-xs font-black text-white">{insight.metric}</span>}</div>
                <p className="mt-4 text-sm leading-6 text-slate-300">{insight.description}</p>
                <div className="mt-4 rounded-xl border border-white/[.06] bg-black/10 p-3"><p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-red-300"><Lightbulb size={14}/> Recommandation</p><p className="mt-1.5 text-xs leading-5 text-slate-300">{insight.recommendation}</p></div>
                <div className="mt-4"><span className={"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold " + severity.className}><StatusIcon size={12}/>{severity.label}</span></div>
              </article>;
            })}
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
          <article className="fleet-card rounded-2xl border p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3"><div><h3 className="font-extrabold text-white">Évolution des dépenses</h3><p className="mt-1 text-xs text-slate-400">Carburant + maintenance · six derniers mois</p></div><Wallet className="text-red-400"/></div>
            <div className="mt-6 grid grid-cols-6 items-end gap-2 sm:gap-4">
              {data.monthly_costs.map(item => <div key={item.month} className="min-w-0 text-center"><div className="flex h-36 items-end justify-center gap-1 rounded-lg bg-white/[.025] px-1"><div title={"Carburant : " + formatMoney(item.fuel)} className="w-1/2 rounded-t-md bg-red-500/80" style={{ height: Math.max(2, item.fuel / maxCost * 100) + "%" }}/><div title={"Maintenance : " + formatMoney(item.maintenance)} className="w-1/2 rounded-t-md bg-amber-400/80" style={{ height: Math.max(2, item.maintenance / maxCost * 100) + "%" }}/></div><p className="mt-2 truncate text-[10px] font-semibold text-slate-400">{monthLabel(item.month)}</p><p className="mt-1 truncate text-[10px] font-bold text-slate-200">{formatMoney(item.total)}</p></div>)}
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-400"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm bg-red-500"/>Carburant</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm bg-amber-400"/>Maintenance</span></div>
          </article>
          <article className="fleet-card rounded-2xl border p-5 sm:p-6">
            <div className="flex items-center justify-between"><div><h3 className="font-extrabold text-white">Conducteurs à accompagner</h3><p className="mt-1 text-xs text-slate-400">Classement des alertes de vitesse</p></div><Users className="text-red-400"/></div>
            {data.speeding_drivers.length ? <div className="mt-5 space-y-3">{data.speeding_drivers.slice(0, 5).map(driver => <div key={driver.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[.035] p-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-white">{driver.name}</p><p className="mt-1 truncate text-[11px] text-slate-500">{driver.vehicles.join(", ") || "Véhicule non affecté"}</p></div><span className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm font-black text-amber-300">{driver.count}</span></div>)}</div> : <p className="mt-5 text-sm text-emerald-300">Aucune alerte de vitesse sur la période.</p>}
          </article>
        </section>

        <section className="fleet-card rounded-2xl border p-5 sm:p-6">
          <div className="flex items-center gap-2"><span className="rounded-xl bg-emerald-500/10 p-2.5 text-emerald-400"><TrendingUp size={19}/></span><div><h3 className="font-extrabold text-white">Plan d'optimisation des coûts</h3><p className="mt-1 text-xs text-slate-400">Actions concrètes proposées par l'analyse.</p></div></div>
          <div className="mt-5 grid gap-3 md:grid-cols-2">{data.recommendations.map((recommendation, index) => <div key={index} className="flex items-start gap-3 rounded-xl border border-white/[.06] bg-white/[.025] p-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-xs font-black text-emerald-300">{index + 1}</span><p className="text-sm leading-6 text-slate-300">{recommendation}</p></div>)}</div>
        </section>

        <section className="rounded-2xl border border-amber-500/20 bg-amber-500/[.06] p-4"><div className="flex items-center gap-2 text-xs font-extrabold text-amber-300"><CalendarClock size={15}/> À SAVOIR SUR LES PRÉVISIONS</div><ul className="mt-2 grid gap-1.5 text-xs leading-5 text-slate-400 md:grid-cols-2">{data.limitations.map(item => <li key={item}>• {item}</li>)}</ul><p className="mt-3 text-[10px] text-slate-500">Dernière analyse : {new Date(data.generated_at).toLocaleString("fr-FR")}</p></section>
      </>}
    </div>
  </main>;
}
