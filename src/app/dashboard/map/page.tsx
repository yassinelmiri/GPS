"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowLeft, Circle, LoaderCircle, RefreshCw, RadioTower, MapPinned } from "lucide-react";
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
  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-7xl mx-auto">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="flex flex-wrap justify-between items-end gap-4 mt-5 mb-6"><div><p className="text-sm font-bold text-blue-600">SUIVI EN DIRECT</p><h1 className="text-3xl font-extrabold text-slate-900 mt-1">Carte GPS Live</h1><p className="text-slate-500 mt-1">Positions réelles et périmètres de sécurité de votre flotte.</p></div><div className="flex items-center gap-3"><span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-700 px-3 py-2 text-xs font-bold"><Circle size={8} fill="currentColor"/> Actualisation 15 s</span><button onClick={()=>void load()} className="p-2.5 bg-white border border-slate-200 rounded-xl" aria-label="Actualiser"><RefreshCw size={17}/></button></div></div>
    {error&&<p role="alert" className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4"><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">Positions live</p><p className="text-2xl font-extrabold mt-1">{positions.length}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">En mouvement</p><p className="text-2xl font-extrabold text-emerald-600 mt-1">{moving}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">À l'arrêt</p><p className="text-2xl font-extrabold mt-1">{stopped}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">Zones GPS</p><p className="text-2xl font-extrabold text-violet-600 mt-1">{geofences.length}</p></div></div>
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm"><div className="flex flex-wrap justify-between items-center gap-3 p-4 border-b border-slate-100"><div className="flex items-center gap-2"><RadioTower className="text-blue-600" size={19}/><div><h2 className="font-bold">Positions des véhicules</h2><p className="text-xs text-slate-500">{updatedAt ? "Dernière synchronisation : " + updatedAt.toLocaleTimeString() : "En attente de données GPS"}</p></div></div><div className="flex items-center gap-3 text-xs"><span className="inline-flex items-center gap-1 text-emerald-700"><Circle size={8} fill="currentColor"/> Véhicule</span><span className="inline-flex items-center gap-1 text-violet-700"><MapPinned size={14}/> Zone</span><span className="inline-flex items-center gap-1 text-slate-500"><Activity size={14}/> Live</span></div></div>
      <div className="h-[62vh] min-h-[420px] relative">{loading?<div className="absolute inset-0 grid place-items-center text-slate-500"><LoaderCircle className="animate-spin mr-2"/>Chargement…</div>:<LiveMap positions={positions} geofences={geofences}/>}
        {!loading&&positions.length===0&&geofences.length===0&&<div className="absolute z-[500] inset-0 pointer-events-none flex items-start justify-center p-4"><div className="pointer-events-auto max-w-md bg-white/95 border border-slate-200 shadow-lg rounded-xl p-4 text-center"><p className="font-bold text-slate-900">Aucune donnée GPS</p><p className="text-sm text-slate-500 mt-1">Enregistrez un appareil, affectez-le à un véhicule et configurez son token pour recevoir les positions.</p><Link href="/dashboard/gps-devices" className="inline-block mt-3 text-sm text-blue-600 font-bold">Configurer les appareils GPS</Link></div></div>}
      </div>
    </section>
    <div className="flex flex-wrap gap-2 mt-4"><Link href="/dashboard/geofences" className="rounded-xl bg-violet-600 text-white text-sm font-bold px-4 py-2.5">Gérer les zones GPS</Link><Link href="/dashboard/gps-devices" className="rounded-xl border border-slate-200 bg-white text-sm font-bold px-4 py-2.5">Appareils GPS</Link></div>
  </div></main>;
}
