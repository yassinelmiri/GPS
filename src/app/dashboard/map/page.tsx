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
  const [historyPeriod,setHistoryPeriod]=useState("today");
  const [historyFrom,setHistoryFrom]=useState("");
  const [historyTo,setHistoryTo]=useState("");
  const [replayIndex,setReplayIndex]=useState(0);
  const [replayPlaying,setReplayPlaying]=useState(false);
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
  async function loadReplay(){
    if(!selectedVehicleId)return;
    setReplayLoading(true);setReplayPlaying(false);
    try{
      const end=new Date();let start=new Date(end);
      if(historyPeriod==="yesterday"){start.setDate(start.getDate()-1);start.setHours(0,0,0,0);end.setDate(end.getDate()-1);end.setHours(23,59,59,999);}
      else if(historyPeriod==="7days"){start.setDate(start.getDate()-6);start.setHours(0,0,0,0);}
      else if(historyPeriod==="custom"){if(!historyFrom||!historyTo)throw new Error("Sélectionnez les deux dates.");start=new Date(historyFrom+"T00:00:00");end.setTime(new Date(historyTo+"T23:59:59").getTime());}
      else start.setHours(0,0,0,0);
      if(start>end)throw new Error("La date de début doit précéder la date de fin.");
      const params=new URLSearchParams({history:"1",vehicle_id:selectedVehicleId,from:start.toISOString(),to:end.toISOString()});
      const response=await fetch("/api/gps/positions?"+params.toString(),{cache:"no-store"});
      const data=await response.json();if(!response.ok)throw new Error(data.error||"Historique GPS indisponible.");
      setHistoryPositions(data.positions??[]);setReplayIndex(0);
    }catch(e){setError(e instanceof Error?e.message:"Erreur de lecture historique.");}
    finally{setReplayLoading(false);}
  }
  const replayPosition=historyPositions[replayIndex]??null;
  useEffect(()=>{if(!replayPlaying||historyPositions.length<2)return;const timer=window.setInterval(()=>setReplayIndex(index=>{if(index>=historyPositions.length-1){setReplayPlaying(false);return index;}return index+1;}),700);return()=>window.clearInterval(timer);},[replayPlaying,historyPositions.length]);
  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-7xl mx-auto">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="flex flex-wrap justify-between items-end gap-4 mt-5 mb-6"><div><p className="text-sm font-bold text-blue-600">SUIVI EN DIRECT</p><h1 className="text-3xl font-extrabold text-slate-900 mt-1">Carte GPS Live</h1><p className="text-slate-500 mt-1">Positions réelles et périmètres de sécurité de votre flotte.</p></div><div className="flex items-center gap-3"><span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-700 px-3 py-2 text-xs font-bold"><Circle size={8} fill="currentColor"/> Actualisation 15 s</span><button onClick={()=>void load()} className="p-2.5 bg-white border border-slate-200 rounded-xl" aria-label="Actualiser"><RefreshCw size={17}/></button></div></div>
    {error&&<p role="alert" className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4"><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">Positions live</p><p className="text-2xl font-extrabold mt-1">{positions.length}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">En mouvement</p><p className="text-2xl font-extrabold text-emerald-600 mt-1">{moving}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">À l'arrêt</p><p className="text-2xl font-extrabold mt-1">{stopped}</p></div><div className="bg-white border border-slate-200 rounded-xl p-4"><p className="text-xs text-slate-500">Zones GPS</p><p className="text-2xl font-extrabold text-violet-600 mt-1">{geofences.length}</p></div></div>
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm"><div className="flex flex-wrap justify-between items-center gap-3 p-4 border-b border-slate-100"><div className="flex items-center gap-2"><RadioTower className="text-blue-600" size={19}/><div><h2 className="font-bold">Positions des véhicules</h2><p className="text-xs text-slate-500">{updatedAt ? "Dernière synchronisation : " + updatedAt.toLocaleTimeString() : "En attente de données GPS"}</p></div></div><div className="flex items-center gap-3 text-xs"><span className="inline-flex items-center gap-1 text-emerald-700"><Circle size={8} fill="currentColor"/> Véhicule</span><span className="inline-flex items-center gap-1 text-violet-700"><MapPinned size={14}/> Zone</span><span className="inline-flex items-center gap-1 text-slate-500"><Activity size={14}/> Live</span></div></div>
      <div className="h-[62vh] min-h-[420px] relative">{loading?<div className="absolute inset-0 grid place-items-center text-slate-500"><LoaderCircle className="animate-spin mr-2"/>Chargement…</div>:<LiveMap positions={positions} geofences={geofences} selectedVehicleId={selectedVehicleId} onSelectVehicle={position=>{setSelectedVehicleId(position.vehicle_id);setHistoryPositions([]);}} historyPositions={historyPositions} replayPosition={replayPosition}/>}
        {!loading&&positions.length===0&&geofences.length===0&&<div className="absolute z-[500] inset-0 pointer-events-none flex items-start justify-center p-4"><div className="pointer-events-auto max-w-md bg-white/95 border border-slate-200 shadow-lg rounded-xl p-4 text-center"><p className="font-bold text-slate-900">Aucune donnée GPS</p><p className="text-sm text-slate-500 mt-1">Enregistrez un appareil, affectez-le à un véhicule et configurez son token pour recevoir les positions.</p><Link href="/dashboard/gps-devices" className="inline-block mt-3 text-sm text-blue-600 font-bold">Configurer les appareils GPS</Link></div></div>}
      </div>
    </section>
    {selectedVehicle&&<section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600"><CarFront size={21}/></span><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Fiche véhicule sélectionné</p><h2 className="font-extrabold text-lg">{selectedVehicle.vehicles?.registration??"Véhicule"} · {[selectedVehicle.vehicles?.make,selectedVehicle.vehicles?.model].filter(Boolean).join(" ")||"Détails GPS"}</h2></div></div>
        <div className="flex items-center gap-2"><span className={"rounded-full px-3 py-1.5 text-xs font-bold "+((selectedVehicle.speed_kmh??0)>3?"bg-emerald-50 text-emerald-700":"bg-amber-50 text-amber-700")}>{(selectedVehicle.speed_kmh??0)>3?"En mouvement":"À l'arrêt"}</span><button type="button" onClick={()=>setSelectedVehicleId(null)} aria-label="Fermer la fiche véhicule" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><X size={17}/></button></div>
      </div>
      <div className="grid gap-4 bg-slate-950 p-4 text-white lg:grid-cols-[1.05fr_1.5fr] lg:p-5">
        <div className="relative flex min-h-[245px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-4">
          <div className="flex items-center justify-between"><span className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">Vue véhicule 3D</span><span className="rounded-full bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-cyan-300">GPS LIVE</span></div>
          <div className="relative mx-auto flex h-[142px] w-full max-w-[300px] items-center justify-center" style={{ perspective: "700px" }}>
            <div className="absolute h-20 w-56 rounded-[50%] bg-cyan-400/10 blur-2xl" />
            <div className="relative h-[72px] w-[174px] rounded-[34px_34px_24px_24px] border border-slate-400/60 bg-gradient-to-b from-slate-300 via-slate-500 to-slate-800 shadow-[0_22px_28px_rgba(0,0,0,0.55)]" style={{ transform: "rotateX(24deg) rotateZ(-8deg)" }}>
              <div className="absolute left-[28px] right-[28px] top-[8px] h-[24px] rounded-[22px_22px_8px_8px] border border-slate-300/40 bg-gradient-to-br from-sky-200/80 via-slate-700 to-slate-950" />
              <div className="absolute left-[35px] right-[35px] top-[37px] h-[15px] rounded-b-xl border-x border-slate-300/30 bg-gradient-to-b from-slate-700 to-slate-900" />
              <div className="absolute -left-[5px] top-[12px] h-[18px] w-[9px] rounded-md bg-slate-950 shadow-[0_39px_0_#020617]" />
              <div className="absolute -right-[5px] top-[12px] h-[18px] w-[9px] rounded-md bg-slate-950 shadow-[0_39px_0_#020617]" />
              <div className="absolute left-[8px] top-[5px] h-2 w-6 rounded-full bg-cyan-100 shadow-[0_0_12px_#67e8f9]" />
              <div className="absolute right-[8px] top-[5px] h-2 w-6 rounded-full bg-cyan-100 shadow-[0_0_12px_#67e8f9]" />
              <div className="absolute bottom-[5px] left-[8px] h-1.5 w-5 rounded-full bg-red-400 shadow-[0_0_10px_#f87171]" />
              <div className="absolute bottom-[5px] right-[8px] h-1.5 w-5 rounded-full bg-red-400 shadow-[0_0_10px_#f87171]" />
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-slate-700 pt-3 text-xs"><span className="text-slate-400">Immatriculation</span><strong>{selectedVehicle.vehicles?.registration??"—"}</strong></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
            <div className="relative grid h-28 w-28 shrink-0 place-items-center rounded-full p-[7px]" style={{ background: `conic-gradient(#22d3ee ${Math.min(100,Math.max(0,(selectedVehicle.speed_kmh??0)/180*100))}%,#334155 0)` }}>
              <div className="grid h-full w-full place-items-center rounded-full bg-slate-950 text-center"><div><Gauge className="mx-auto mb-1 text-cyan-300" size={18}/><p className="text-2xl font-black tabular-nums">{Number(selectedVehicle.speed_kmh??0).toFixed(0)}</p><p className="text-[9px] font-bold uppercase text-slate-500">km/h</p></div></div>
            </div>
            <div><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Vitesse actuelle</p><p className="mt-1 text-sm font-bold">{(selectedVehicle.speed_kmh??0)>3?"En déplacement":"Véhicule arrêté"}</p><p className="mt-2 text-[11px] text-slate-500">Limite visuelle 180 km/h</p></div>
          </div>
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
            <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Régime moteur</span><Activity size={17} className="text-amber-300"/></div>
            <p className="mt-3 text-2xl font-black tabular-nums">{selectedVehicle.engine_rpm!=null?Number(selectedVehicle.engine_rpm).toLocaleString("fr-FR"):"—"} <span className="text-xs font-semibold text-slate-500">RPM</span></p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-700"><div className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500" style={{width:`${Math.min(100,Math.max(0,(selectedVehicle.engine_rpm??0)/7000*100))}%`}}/></div>
            <p className="mt-2 text-[10px] text-slate-500">Température moteur : {selectedVehicle.coolant_temp_c!=null?Number(selectedVehicle.coolant_temp_c).toFixed(0)+" °C":"Non disponible"}</p>
          </div>
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-400"><Fuel size={15} className="text-emerald-300"/> Carburant</div>
            <p className="mt-2 text-2xl font-black">{selectedVehicle.fuel_level_pct!=null?Number(selectedVehicle.fuel_level_pct).toFixed(0)+" %":selectedVehicle.fuel_liters!=null?Number(selectedVehicle.fuel_liters).toFixed(1)+" L":"—"}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-700"><div className="h-full rounded-full bg-emerald-400" style={{width:`${Math.min(100,Math.max(0,selectedVehicle.fuel_level_pct??0))}%`}}/></div>
            <p className="mt-2 text-[10px] text-slate-500">{selectedVehicle.fuel_level_pct!=null?"Niveau reçu du tracker":selectedVehicle.fuel_liters!=null?"Volume reçu du tracker":"Capteur carburant non disponible"}</p>
          </div>
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-400"><Route size={15} className="text-cyan-300"/> Kilométrage</div>
            <p className="mt-2 text-2xl font-black tabular-nums">{Number(selectedVehicle.odometer_km??selectedVehicle.total_distance_km??0).toLocaleString("fr-FR",{maximumFractionDigits:1})} <span className="text-xs text-slate-500">km</span></p>
            <p className="mt-3 text-[10px] text-slate-500">Compteur tracker ou distance des trajets</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
        <div className="bg-white p-4"><p className="text-xs text-slate-500">État moteur</p><p className="mt-2 text-lg font-extrabold">{selectedVehicle.engine_on==null?"Non disponible":selectedVehicle.engine_on?"Allumé":"Éteint"}</p></div>
        <div className="bg-white p-4"><p className="text-xs text-slate-500">Batterie</p><p className="mt-2 text-lg font-extrabold">{selectedVehicle.battery_voltage!=null?Number(selectedVehicle.battery_voltage).toFixed(1)+" V":"Non disponible"}</p></div>
        <div className="bg-white p-4"><p className="text-xs text-slate-500">Dernière position GPS</p><p className="mt-2 text-sm font-bold">{new Date(selectedVehicle.recorded_at).toLocaleString("fr-FR")}</p></div>
        <div className="bg-white p-4"><p className="text-xs text-slate-500">Coordonnées</p><p className="mt-2 text-sm font-bold tabular-nums">{selectedVehicle.latitude.toFixed(5)}, {selectedVehicle.longitude.toFixed(5)}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3"><p className="text-xs text-slate-500">Cliquez sur un autre marqueur pour afficher ses informations.</p><div className="flex flex-wrap items-center gap-2"><select value={historyPeriod} onChange={event=>setHistoryPeriod(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700"><option value="today">Aujourd’hui</option><option value="yesterday">Hier</option><option value="7days">7 derniers jours</option><option value="custom">Période personnalisée</option></select>{historyPeriod==="custom"&&<><input type="date" value={historyFrom} onChange={event=>setHistoryFrom(event.target.value)} className="rounded-lg border border-slate-200 px-2 py-2 text-xs"/><input type="date" value={historyTo} onChange={event=>setHistoryTo(event.target.value)} className="rounded-lg border border-slate-200 px-2 py-2 text-xs"/></>}<button type="button" disabled={replayLoading} onClick={()=>void loadReplay()} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{replayLoading?"Chargement…":"Afficher historique"}</button></div></div>
      {historyPositions.length>0&&<div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-5 py-3"><span className="text-xs font-semibold text-amber-700">{historyPositions.length} positions · {replayIndex+1}/{historyPositions.length}</span><button type="button" onClick={()=>{setReplayIndex(0);setReplayPlaying(false);}} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold">Début</button><button type="button" onClick={()=>setReplayPlaying(value=>!value)} className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-white">{replayPlaying?"Pause":"▶ Lire le replay"}</button><input aria-label="Position du replay" type="range" min={0} max={Math.max(0,historyPositions.length-1)} value={replayIndex} onChange={event=>{setReplayPlaying(false);setReplayIndex(Number(event.target.value));}} className="min-w-32 flex-1 accent-amber-500"/>{replayPosition&&<span className="text-xs text-slate-500">{new Date(replayPosition.recorded_at).toLocaleString("fr-FR")} · {Number(replayPosition.speed_kmh??0).toFixed(0)} km/h</span>}</div>}
      <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">Le kilométrage utilise le compteur du tracker lorsqu’il est disponible, sinon la distance cumulée des trajets enregistrés.</p>
    </section>}
    <div className="flex flex-wrap gap-2 mt-4"><Link href="/dashboard/geofences" className="rounded-xl bg-violet-600 text-white text-sm font-bold px-4 py-2.5">Gérer les zones GPS</Link><Link href="/dashboard/gps-devices" className="rounded-xl border border-slate-200 bg-white text-sm font-bold px-4 py-2.5">Appareils GPS</Link></div>
  </div></main>;
}
