"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowLeft, Circle, LoaderCircle, RefreshCw, RadioTower, MapPinned, Gauge, Fuel, Route, Clock3, X, CarFront } from "lucide-react";
import type { LiveGeofence, LivePosition } from "@/components/gps/live-map";

const LiveMap = dynamic(() => import("@/components/gps/live-map"), {
  ssr: false,
  loading: () => <div className="h-full grid place-items-center text-slate-500"><LoaderCircle className="animate-spin mr-2"/>Chargement de la carte…</div>,
});

export default function LiveTrackingPage() {
  const [positions,setPositions]=useState<LivePosition[]>([]);
  const [geofences,setGeofences]=useState<LiveGeofence[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [updatedAt,setUpdatedAt]=useState<Date|null>(null);
  const [selectedVehicleId,setSelectedVehicleId]=useState<string|null>(null);
  const [historyPositions,setHistoryPositions]=useState<LivePosition[]>([]);
  const [replayLoading,setReplayLoading]=useState(false);
  const load=useCallback(async()=>{
    try{
      const [positionResponse,geofenceResponse]=await Promise.all([
        fetch("/api/gps/positions",{cache:"no-store"}),
        fetch("/api/geofences",{cache:"no-store"}),
      ]);
      const [positionData,geofenceData]=await Promise.all([positionResponse.json(),geofenceResponse.json()]);
      if(!positionResponse.ok)throw new Error(positionData.error||"Impossible de charger les positions GPS.");
      if(!geofenceResponse.ok)throw new Error(geofenceData.error||"Impossible de charger les zones GPS.");
      setPositions(positionData.positions||[]);setGeofences(geofenceData.geofences||[]);setUpdatedAt(new Date());setError("");
    }catch(e){setError(e instanceof Error?e.message:"Erreur de connexion.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),15000);return()=>window.clearInterval(timer);},[load]);
  const moving=positions.filter(p=>(p.speed_kmh??0)>3).length;
  const stopped=positions.length-moving;
  const selectedVehicle=positions.find(position=>position.vehicle_id===selectedVehicleId)??null;
  async function loadReplay(){if(!selectedVehicleId)return;setReplayLoading(true);try{const response=await fetch('/api/gps/positions?history=1&vehicle_id='+encodeURIComponent(selectedVehicleId),{cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error||'Historique GPS indisponible.');setHistoryPositions(data.positions??[]);}catch(e){setError(e instanceof Error?e.message:'Erreur de lecture historique.');}finally{setReplayLoading(false);}}
  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-7xl mx-auto">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="flex flex-wrap justify-between items-end gap-4 mt-5 mb-6"><div><p className="text-sm font-bold text-blue-600">SUIVI EN DIRECT</p><h1 className="text-3xl font-extrabold text-slate-900 mt-1">Carte GPS Live</h1><p className="text-slate-500 mt-1">Positions réelles et périmètres de sécurité de votre flotte.</p></div><div className="flex items-center gap-3"><span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-700 px-3 py-2 text-xs font-bold"><Circle size={8} fill="currentColor"/> Actualisation 15 s</span><button onClick={()=>void load()} className="p-2.5 bg-white border border-slate-200 rounded-xl" aria-label="Actualiser"><RefreshCw size={17}/></button></div></div>
    {error&&<p role="alert" className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4"><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">Positions live</p><p className="text-2xl font-extrabold mt-1">{positions.length}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">En mouvement</p><p className="text-2xl font-extrabold text-emerald-600 mt-1">{moving}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">À l'arrêt</p><p className="text-2xl font-extrabold mt-1">{stopped}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">Zones GPS</p><p className="text-2xl font-extrabold text-violet-600 mt-1">{geofences.length}</p></div></div>
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm"><div className="flex flex-wrap justify-between items-center gap-3 p-4 border-b border-slate-100"><div className="flex items-center gap-2"><RadioTower className="text-blue-600" size={19}/><div><h2 className="font-bold">Positions des véhicules</h2><p className="text-xs text-slate-500">{updatedAt ? "Dernière synchronisation : " + updatedAt.toLocaleTimeString() : "En attente de données GPS"}</p></div></div><div className="flex items-center gap-3 text-xs"><span className="inline-flex items-center gap-1 text-emerald-700"><Circle size={8} fill="currentColor"/> Véhicule</span><span className="inline-flex items-center gap-1 text-violet-700"><MapPinned size={14}/> Zone</span><span className="inline-flex items-center gap-1 text-slate-500"><Activity size={14}/> Live</span></div></div>
      <div className="h-[62vh] min-h-[420px] relative">{loading?<div className="absolute inset-0 grid place-items-center text-slate-500"><LoaderCircle className="animate-spin mr-2"/>Chargement…</div>:<LiveMap positions={positions} geofences={geofences} selectedVehicleId={selectedVehicleId} onSelectVehicle={position=>{setSelectedVehicleId(position.vehicle_id);setHistoryPositions([]);}} historyPositions={historyPositions}/>}
        {!loading&&positions.length===0&&geofences.length===0&&<div className="absolute z-[500] inset-0 pointer-events-none flex items-start justify-center p-4"><div className="pointer-events-auto max-w-md bg-white/95 border border-slate-200 shadow-lg rounded-xl p-4 text-center"><p className="font-bold text-slate-900">Aucune donnée GPS</p><p className="text-sm text-slate-500 mt-1">Enregistrez un appareil, affectez-le à un véhicule et configurez son token pour recevoir les positions.</p><Link href="/dashboard/gps-devices" className="inline-block mt-3 text-sm text-blue-600 font-bold">Configurer les appareils GPS</Link></div></div>}
      </div>
    </section>
    {selectedVehicle&&<section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600"><CarFront size={21}/></span><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Fiche véhicule sélectionné</p><h2 className="font-extrabold text-lg">{selectedVehicle.vehicles?.registration??"Véhicule"} · {[selectedVehicle.vehicles?.make,selectedVehicle.vehicles?.model].filter(Boolean).join(" ")||"Détails GPS"}</h2></div></div>
        <div className="flex items-center gap-2"><span className={"rounded-full px-3 py-1.5 text-xs font-bold "+((selectedVehicle.speed_kmh??0)>3?"bg-emerald-50 text-emerald-700":"bg-amber-50 text-amber-700")}>{(selectedVehicle.speed_kmh??0)>3?"En mouvement":"À l'arrêt"}</span><button type="button" onClick={()=>setSelectedVehicleId(null)} aria-label="Fermer la fiche véhicule" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><X size={17}/></button></div>
      </div>
      <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
        <div className="bg-white p-4"><div className="flex items-center gap-2 text-xs text-slate-500"><Gauge size={16}/> Vitesse actuelle</div><p className="mt-2 text-2xl font-extrabold">{Number(selectedVehicle.speed_kmh??0).toFixed(0)} <span className="text-sm font-semibold text-slate-500">km/h</span></p></div>
        <div className="bg-white p-4"><div className="flex items-center gap-2 text-xs text-slate-500"><Route size={16}/> Distance des trajets</div><p className="mt-2 text-2xl font-extrabold">{Number(selectedVehicle.odometer_km??selectedVehicle.total_distance_km??0).toLocaleString("fr-FR",{maximumFractionDigits:1})} <span className="text-sm font-semibold text-slate-500">km</span></p></div>
        <div className="bg-white p-4"><div className="flex items-center gap-2 text-xs text-slate-500"><Fuel size={16}/> Carburant</div><p className="mt-2 text-2xl font-extrabold">{selectedVehicle.fuel_level_pct!=null?Number(selectedVehicle.fuel_level_pct).toFixed(0)+" %":selectedVehicle.fuel_liters!=null?Number(selectedVehicle.fuel_liters).toFixed(1)+" L":"—"}</p><p className="mt-1 text-[11px] text-slate-400">{selectedVehicle.fuel_level_pct!=null?"Niveau transmis par le tracker":selectedVehicle.fuel_liters!=null?"Volume transmis par le tracker":"Donnée non disponible"}</p></div>
        <div className="bg-white p-4"><div className="flex items-center gap-2 text-xs text-slate-500"><Clock3 size={16}/> Dernière position</div><p className="mt-2 text-sm font-bold">{new Date(selectedVehicle.recorded_at).toLocaleString("fr-FR")}</p><p className="mt-1 text-[11px] text-slate-400">GPS · {selectedVehicle.latitude.toFixed(5)}, {selectedVehicle.longitude.toFixed(5)}</p><p className="mt-1 text-[11px] text-slate-500">Moteur : {selectedVehicle.engine_on==null?"—":selectedVehicle.engine_on?"Allumé":"Éteint"}{selectedVehicle.battery_voltage!=null?" · Batterie "+Number(selectedVehicle.battery_voltage).toFixed(1)+" V":""}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3"><p className="text-xs text-slate-500">Cliquez sur un autre marqueur pour afficher ses informations.</p><button type="button" disabled={replayLoading} onClick={()=>void loadReplay()} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{replayLoading?'Chargement…':historyPositions.length?'Actualiser Replay':'Replay GPS'}</button></div>
      {historyPositions.length>0&&<p className="border-t border-slate-100 px-5 py-2 text-xs font-semibold text-amber-700">Replay chargé : {historyPositions.length} positions sur la carte.</p>}
      <p className="hidden">Cliquez sur un autre marqueur pour afficher ses informations. Le kilométrage affiché utilise le compteur transmis par le tracker lorsqu’il est disponible, sinon la distance cumulée des trajets enregistrés.</p>
    </section>}
    <div className="flex flex-wrap gap-2 mt-4"><Link href="/dashboard/geofences" className="rounded-xl bg-violet-600 text-white text-sm font-bold px-4 py-2.5">Gérer les zones GPS</Link><Link href="/dashboard/gps-devices" className="rounded-xl border border-slate-200 bg-white text-sm font-bold px-4 py-2.5">Appareils GPS</Link></div>
  </div></main>;
}
