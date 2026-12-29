"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileSpreadsheet, LoaderCircle, RefreshCw, Route, CarFront, Gauge, Bell } from "lucide-react";

type Vehicle = { id: string; registration: string; make: string | null; model: string | null; status: "moving" | "stopped" | "offline" };
type Trip = { id: string; vehicle_id: string; started_at: string; ended_at: string | null; distance_km: number | null; vehicles: { registration: string; make: string | null; model: string | null } | null };
type Alert = { id: string; kind: string; created_at: string; read_at: string | null };

const dateInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const csvCell = (value: unknown) => '"' + String(value ?? "").replace(/"/g, '""') + '"';

export default function ReportsPage() {
  const today = dateInput(new Date());
  const monthStart = dateInput(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [tripResponse, vehicleResponse, alertResponse] = await Promise.all([
        fetch("/api/trips", { cache: "no-store" }),
        fetch("/api/vehicles", { cache: "no-store" }),
        fetch("/api/alerts", { cache: "no-store" }),
      ]);
      const [tripData, vehicleData, alertData] = await Promise.all([
        tripResponse.json(), vehicleResponse.json(), alertResponse.json(),
      ]);
      if (!tripResponse.ok) throw new Error(tripData.error || "Impossible de charger les trajets.");
      if (!vehicleResponse.ok) throw new Error(vehicleData.error || "Impossible de charger les véhicules.");
      if (!alertResponse.ok) throw new Error(alertData.error || "Impossible de charger les alertes.");
      setTrips(tripData.trips ?? []);
      setVehicles(vehicleData.vehicles ?? []);
      setAlerts(alertData.alerts ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de chargement des rapports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filteredTrips = useMemo(() => trips.filter((trip) => {
    const day = dateInput(new Date(trip.started_at));
    return day >= from && day <= to;
  }), [trips, from, to]);

  const filteredAlerts = useMemo(() => alerts.filter((alert) => {
    const day = dateInput(new Date(alert.created_at));
    return day >= from && day <= to;
  }), [alerts, from, to]);

  const totalDistance = filteredTrips.reduce((sum, trip) => sum + Number(trip.distance_km ?? 0), 0);
  const completedTrips = filteredTrips.filter((trip) => Boolean(trip.ended_at)).length;
  const activeTrips = filteredTrips.length - completedTrips;
  const averageDistance = filteredTrips.length ? totalDistance / filteredTrips.length : 0;

  const byVehicle = useMemo(() => vehicles.map((vehicle) => {
    const rows = filteredTrips.filter((trip) => trip.vehicle_id === vehicle.id);
    return {
      ...vehicle,
      trips: rows.length,
      distance: rows.reduce((sum, trip) => sum + Number(trip.distance_km ?? 0), 0),
    };
  }).sort((a, b) => b.distance - a.distance), [vehicles, filteredTrips]);

  function exportCsv() {
    const header = ["Véhicule", "Immatriculation", "Début", "Fin", "Distance (km)", "Statut"];
    const rows = filteredTrips.map((trip) => [
      [trip.vehicles?.make, trip.vehicles?.model].filter(Boolean).join(" ") || "Véhicule",
      trip.vehicles?.registration ?? "",
      new Date(trip.started_at).toLocaleString("fr-FR"),
      trip.ended_at ? new Date(trip.ended_at).toLocaleString("fr-FR") : "En cours",
      trip.distance_km ?? "",
      trip.ended_at ? "Terminé" : "En cours",
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `fleetpilot-rapports-${from}-${to}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-6xl mx-auto">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="flex flex-wrap justify-between items-end gap-4 mt-5 mb-6">
      <div><p className="text-sm font-bold text-blue-600">ANALYSE DE PERFORMANCE</p><h1 className="text-3xl font-extrabold mt-1">Rapports & statistiques</h1><p className="text-slate-500 mt-1">Analysez les trajets, les distances et l'activité de votre flotte.</p></div>
      <button onClick={exportCsv} disabled={loading || filteredTrips.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-3 text-sm font-bold disabled:opacity-50"><Download size={17}/> Exporter CSV</button>
    </div>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</p>}
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm mb-5">
      <div className="flex items-center gap-2 mb-3"><FileSpreadsheet size={18} className="text-blue-600"/><h2 className="font-bold">Période du rapport</h2></div>
      <div className="grid sm:grid-cols-2 gap-3 max-w-xl">
        <label className="text-sm font-semibold">Du<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="mt-1.5 w-full border border-slate-200 rounded-xl p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Au<input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="mt-1.5 w-full border border-slate-200 rounded-xl p-3 font-normal"/></label>
      </div>
    </section>
    {loading ? <div className="bg-white border border-slate-200 rounded-2xl p-14 text-center text-slate-500"><LoaderCircle className="animate-spin inline mr-2"/>Chargement des rapports…</div> : <>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-5">
        <article className="bg-white border border-slate-200 rounded-2xl p-5"><span className="text-slate-500 text-sm flex items-center gap-2"><Route size={16}/> Trajets</span><p className="text-3xl font-extrabold mt-2">{filteredTrips.length}</p><p className="text-xs text-slate-400 mt-1">{completedTrips} terminés · {activeTrips} en cours</p></article>
        <article className="bg-white border border-slate-200 rounded-2xl p-5"><span className="text-slate-500 text-sm flex items-center gap-2"><Gauge size={16}/> Distance totale</span><p className="text-3xl font-extrabold mt-2">{totalDistance.toFixed(1)}</p><p className="text-xs text-slate-400 mt-1">Kilomètres renseignés</p></article>
        <article className="bg-white border border-slate-200 rounded-2xl p-5"><span className="text-slate-500 text-sm flex items-center gap-2"><CarFront size={16}/> Distance / trajet</span><p className="text-3xl font-extrabold mt-2">{averageDistance.toFixed(1)}</p><p className="text-xs text-slate-400 mt-1">Kilomètres en moyenne</p></article>
        <article className="bg-white border border-slate-200 rounded-2xl p-5"><span className="text-slate-500 text-sm flex items-center gap-2"><Bell size={16}/> Alertes</span><p className="text-3xl font-extrabold mt-2">{filteredAlerts.length}</p><p className="text-xs text-slate-400 mt-1">{filteredAlerts.filter((a) => !a.read_at).length} non lues</p></article>
      </div>
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden mb-5">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center"><div><h2 className="font-bold text-lg">Performance par véhicule</h2><p className="text-xs text-slate-500 mt-1">Classement selon la distance des trajets enregistrés.</p></div><button onClick={() => void load()} className="p-2.5 border border-slate-200 rounded-xl" aria-label="Actualiser"><RefreshCw size={17}/></button></div>
        {byVehicle.length === 0 ? <p className="p-10 text-center text-slate-500">Aucun véhicule enregistré.</p> : <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-4">Véhicule</th><th className="p-4">Immatriculation</th><th className="p-4">Trajets</th><th className="p-4">Distance</th><th className="p-4">Statut actuel</th></tr></thead><tbody>{byVehicle.map((v) => <tr key={v.id} className="border-t border-slate-100"><td className="p-4 font-semibold">{[v.make, v.model].filter(Boolean).join(" ") || "Véhicule"}</td><td className="p-4 font-mono">{v.registration}</td><td className="p-4">{v.trips}</td><td className="p-4 font-bold">{v.distance.toFixed(1)} km</td><td className="p-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">{v.status === "moving" ? "En mouvement" : v.status === "stopped" ? "À l'arrêt" : "Hors ligne"}</span></td></tr>)}</tbody></table></div>}
      </section>
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100"><h2 className="font-bold text-lg">Détail des trajets</h2><p className="text-xs text-slate-500 mt-1">Les données affichées proviennent de l'historique de votre entreprise.</p></div>
        {filteredTrips.length === 0 ? <p className="p-10 text-center text-slate-500">Aucun trajet sur cette période.</p> : <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-4">Véhicule</th><th className="p-4">Départ</th><th className="p-4">Arrivée</th><th className="p-4">Distance</th><th className="p-4">État</th></tr></thead><tbody>{filteredTrips.map((trip) => <tr key={trip.id} className="border-t border-slate-100"><td className="p-4 font-semibold">{trip.vehicles?.registration ?? "Véhicule"}</td><td className="p-4">{new Date(trip.started_at).toLocaleString("fr-FR")}</td><td className="p-4">{trip.ended_at ? new Date(trip.ended_at).toLocaleString("fr-FR") : "—"}</td><td className="p-4">{trip.distance_km == null ? "—" : Number(trip.distance_km).toFixed(1) + " km"}</td><td className="p-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">{trip.ended_at ? "Terminé" : "En cours"}</span></td></tr>)}</tbody></table></div>}
      </section>
    </>}
  </div></main>;
}
