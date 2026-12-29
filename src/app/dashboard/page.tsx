"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, Bell, CarFront, ChevronRight, FileSpreadsheet, LoaderCircle, MapPinned, RadioTower, RefreshCw, Route, Users, Wrench } from "lucide-react";

type Vehicle = { id: string; registration: string; make: string | null; model: string | null; status: "moving" | "stopped" | "offline" };
type Summary = {
  branding?: { dashboard_title?: string; dashboard_color?: string };
  accessModules: string[];
  metrics: { vehicles: number; drivers: number; devices: number; unreadAlerts: number; pendingMaintenance: number; tripsToday: number; moving: number; stopped: number; offline: number };
  recentVehicles: Vehicle[];
  livePositions: { id: number; vehicle_id: string; recorded_at: string }[];
};

export default function Dashboard() {
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/dashboard/summary", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de charger le tableau de bord.");
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  const metrics = data?.metrics;
  const total = Math.max(1, metrics?.vehicles ?? 0);
  const cards = [
    { label: "Véhicules", value: metrics?.vehicles ?? 0, icon: CarFront, href: "/dashboard/vehicles", key: "vehicles" },
    { label: "Conducteurs", value: metrics?.drivers ?? 0, icon: Users, href: "/dashboard/drivers", key: "drivers" },
    { label: "Appareils GPS", value: metrics?.devices ?? 0, icon: RadioTower, href: "/dashboard/gps-devices", key: "gps_devices" },
    { label: "Alertes non lues", value: metrics?.unreadAlerts ?? 0, icon: AlertTriangle, href: "/dashboard/alerts", key: "alerts" },
  ];
  const status = [
    { label: "En mouvement", value: metrics?.moving ?? 0, color: "bg-emerald-500", text: "text-emerald-400" },
    { label: "À l'arrêt", value: metrics?.stopped ?? 0, color: "bg-amber-400", text: "text-amber-300" },
    { label: "Hors ligne", value: metrics?.offline ?? 0, color: "bg-slate-500", text: "text-slate-400" },
  ];
  const statusLabel = { moving: "En mouvement", stopped: "À l'arrêt", offline: "Hors ligne" };
  const statusClass = { moving: "text-emerald-400 bg-emerald-500/10", stopped: "text-amber-300 bg-amber-500/10", offline: "text-slate-400 bg-slate-500/10" };

  return <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 xl:p-8">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[.2em] text-red-400">VUE GLOBALE</p><h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">Vue de votre flotte</h2><p className="mt-2 text-sm text-slate-400">Suivez vos véhicules et vos opérations en temps réel.</p></div>
      <button onClick={() => void load()} className="fleet-button-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"><RefreshCw size={15}/> Actualiser</button>
    </div>
    {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-5">
      {cards.filter(card => data?.accessModules?.includes(card.key)).map(({ label, value, icon: Icon, href }) => <Link key={label} href={href} className="fleet-card group rounded-2xl border p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-400 sm:text-sm">{label}</span><span className="rounded-xl bg-red-500/10 p-2.5 text-red-400"><Icon size={19}/></span></div>
        <p className="mt-4 text-3xl font-black text-white">{loading ? <LoaderCircle className="animate-spin text-slate-500" size={25}/> : value}</p>
        <p className="mt-2 text-xs font-bold text-red-400">Voir les détails <ChevronRight className="inline" size={14}/></p>
      </Link>)}
    </div>
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <section className="fleet-card rounded-2xl border p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-extrabold text-white">État de la flotte</h3><p className="mt-1 text-xs text-slate-400">Répartition des véhicules par statut</p></div><Link href="/dashboard/map" className="text-sm font-bold text-red-400 hover:text-red-300">Ouvrir la carte <ChevronRight className="inline" size={15}/></Link></div>
        <div className="mt-8 grid grid-cols-3 gap-2 text-center">{status.map(item => <div key={item.label}><p className="text-[11px] text-slate-400 sm:text-xs">{item.label}</p><p className={"mt-2 text-2xl font-black " + item.text}>{loading ? "—" : item.value}</p></div>)}</div>
        <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-slate-800">{status.map(item => <div key={item.label} className={item.color} style={{ width: ((item.value / total) * 100) + "%" }}/>)}</div>
        <p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><Activity size={14} className="text-red-400"/>{data?.livePositions?.length ?? 0} véhicule(s) avec une position GPS disponible.</p>
        <div className="mt-5 flex flex-wrap gap-2"><Link href="/dashboard/vehicles" className="fleet-button-primary rounded-xl px-4 py-2.5 text-sm font-bold">Gérer les véhicules</Link><Link href="/dashboard/map" className="fleet-button-secondary rounded-xl px-4 py-2.5 text-sm font-bold">Carte GPS</Link></div>
      </section>
      <section className="fleet-card rounded-2xl border p-5 sm:p-6">
        <h3 className="font-extrabold text-white">Activité à suivre</h3><p className="mt-1 text-xs text-slate-400">Les opérations importantes</p>
        <div className="mt-6 space-y-2">
          <Link href="/dashboard/trips" className="fleet-row flex items-center justify-between rounded-xl p-3"><span className="flex items-center gap-3 text-sm text-slate-300"><Route size={17} className="text-red-400"/> Trajets aujourd'hui</span><b className="text-lg text-white">{metrics?.tripsToday ?? "—"}</b></Link>
          <Link href="/dashboard/maintenance" className="fleet-row flex items-center justify-between rounded-xl p-3"><span className="flex items-center gap-3 text-sm text-slate-300"><Wrench size={17} className="text-red-400"/> Maintenance à faire</span><b className="text-lg text-white">{metrics?.pendingMaintenance ?? "—"}</b></Link>
          <Link href="/dashboard/alerts" className="fleet-row flex items-center justify-between rounded-xl p-3"><span className="flex items-center gap-3 text-sm text-slate-300"><Bell size={17} className="text-red-400"/> Alertes non lues</span><b className="text-lg text-white">{metrics?.unreadAlerts ?? "—"}</b></Link>
        </div>
      </section>
    </div>
    <section className="fleet-card overflow-hidden rounded-2xl border">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5 sm:px-6"><div><h3 className="font-extrabold text-white">Véhicules récents</h3><p className="mt-1 text-xs text-slate-400">Derniers véhicules enregistrés</p></div><Link href="/dashboard/vehicles" className="text-sm font-bold text-red-400">Tous les véhicules <ChevronRight className="inline" size={15}/></Link></div>
      {loading ? <p className="p-8 text-center text-slate-500"><LoaderCircle className="mr-2 inline animate-spin"/>Chargement…</p> : !data?.recentVehicles?.length ? <p className="p-10 text-center text-sm text-slate-400">Aucun véhicule enregistré pour le moment.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-white/[.025] text-xs text-slate-500"><tr><th className="p-4">Véhicule</th><th className="p-4">Immatriculation</th><th className="p-4">Statut</th></tr></thead><tbody>{data.recentVehicles.map(vehicle => <tr key={vehicle.id} className="border-t border-white/5"><td className="p-4 font-bold text-slate-200">{[vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Véhicule"}</td><td className="p-4 font-mono text-slate-400">{vehicle.registration}</td><td className="p-4"><span className={"rounded-full px-3 py-1 text-xs font-bold " + statusClass[vehicle.status]}>{statusLabel[vehicle.status]}</span></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
