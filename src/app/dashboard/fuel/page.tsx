"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Fuel, Plus, RefreshCw, LoaderCircle, Gauge, Wallet, CarFront } from "lucide-react";
import Modal from "@/components/ui/modal";

type Vehicle = { id: string; registration: string; make: string | null; model: string | null };
type Consumption = {vehicle_id:string;registration:string;liters:number;distance_km:number;liters_per_100km:number|null;refuels:number};
type Loss = {vehicle_id:string;registration:string;from:string;to:string;drop_pct:number;message:string};
type FuelLog = {
  id: string; vehicle_id: string; logged_at: string; liters: number; price_per_liter: number | null;
  total_cost: number | null; odometer_km: number | null; fuel_level_pct: number | null;
  station: string | null; notes: string | null; source: "manual" | "tracker";
  vehicles: { registration: string; make: string | null; model: string | null } | null;
};
const localDateTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16);

export default function FuelPage() {
  const [vehicles,setVehicles]=useState<Vehicle[]>([]);
  const [logs,setLogs]=useState<FuelLog[]>([]);\n  const [consumption,setConsumption]=useState<Consumption[]>([]);\n  const [losses,setLosses]=useState<Loss[]>([]);\n  const [telemetryAvailable,setTelemetryAvailable]=useState(false);
  const [vehicleId,setVehicleId]=useState("");
  const [loggedAt,setLoggedAt]=useState(localDateTime());
  const [liters,setLiters]=useState("");
  const [price,setPrice]=useState("");
  const [odometer,setOdometer]=useState("");
  const [level,setLevel]=useState("");
  const [station,setStation]=useState("");
  const [notes,setNotes]=useState("");
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [migrationRequired,setMigrationRequired]=useState(false);

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const [fr,vr]=await Promise.all([fetch("/api/fuel",{cache:"no-store"}),fetch("/api/vehicles",{cache:"no-store"})]);
      const [fd,vd]=await Promise.all([fr.json(),vr.json()]);
      if(!fr.ok)throw new Error(fd.error||"Impossible de charger les ravitaillements.");
      if(!vr.ok)throw new Error(vd.error||"Impossible de charger les véhicules.");
      setLogs(fd.fuel_logs??[]);setVehicles(vd.vehicles??[]);setMigrationRequired(Boolean(fd.migration_required));setConsumption(fd.consumption??[]);setLosses(fd.suspected_losses??[]);setTelemetryAvailable(Boolean(fd.telemetry_available));
      if(!vehicleId&&vd.vehicles?.[0])setVehicleId(vd.vehicles[0].id);
    }catch(e){setError(e instanceof Error?e.message:"Erreur de chargement.");}
    finally{setLoading(false);}
  },[vehicleId]);
  useEffect(()=>{void load();},[load]);

  const totalLiters=useMemo(()=>logs.reduce((sum,row)=>sum+Number(row.liters||0),0),[logs]);
  const totalCost=useMemo(()=>logs.reduce((sum,row)=>sum+Number(row.total_cost||0),0),[logs]);

  async function submit(event:FormEvent){
    event.preventDefault();setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch("/api/fuel",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        vehicle_id:vehicleId,logged_at:new Date(loggedAt).toISOString(),liters:Number(liters),
        price_per_liter:price?Number(price):null,odometer_km:odometer?Number(odometer):null,
        fuel_level_pct:level?Number(level):null,station,notes,
      })});
      const data=await response.json();if(!response.ok)throw new Error(data.error||"Enregistrement impossible.");
      setOpen(false);setLiters("");setPrice("");setOdometer("");setLevel("");setStation("");setNotes("");
      setNotice("Plein enregistré.");await load();
    }catch(e){setError(e instanceof Error?e.message:"Erreur d'enregistrement.");}
    finally{setBusy(false);}
  }

  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="mx-auto max-w-6xl">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="mt-5 mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm font-bold text-blue-600">GESTION DE FLOTTE</p><h1 className="mt-1 text-3xl font-extrabold">Carburant</h1><p className="mt-1 text-slate-500">Suivi des pleins, coûts et kilométrage par véhicule.</p></div>
      <button type="button" onClick={()=>setOpen(true)} disabled={!vehicles.length||migrationRequired} title={migrationRequired?"Appliquez d'abord la migration SQL 0011":undefined} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-40"><Plus size={17}/> Enregistrer un plein</button>
    </div>
    {error&&<p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice&&<p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    {migrationRequired&&<p role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">La table de carburant n'est pas encore créée dans Supabase. Appliquez <strong>supabase/migrations/0011_telematics_fuel_and_driving.sql</strong> dans SQL Editor pour activer l'enregistrement des pleins.</p>}
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <article className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-sm text-slate-500"><Fuel size={17}/> Volume enregistré</div><p className="mt-2 text-3xl font-extrabold">{totalLiters.toLocaleString("fr-FR",{maximumFractionDigits:1})} <span className="text-sm text-slate-500">L</span></p></article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-sm text-slate-500"><Wallet size={17}/> Dépenses enregistrées</div><p className="mt-2 text-3xl font-extrabold">{totalCost.toLocaleString("fr-FR",{maximumFractionDigits:2})} <span className="text-sm text-slate-500">MAD*</span></p></article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-sm text-slate-500"><CarFront size={17}/> Véhicules suivis</div><p className="mt-2 text-3xl font-extrabold">{vehicles.length}</p></article>
    </div>
    <section className="mb-5 grid gap-3 lg:grid-cols-2">
      <article className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Consommation par véhicule</h2><p className="mt-1 text-xs text-slate-500">Estimation L/100 km calculée entre deux pleins avec kilométrage.</p></div><Gauge className="text-blue-600"/></div>
        {consumption.filter(v=>v.liters_per_100km!==null).length===0?<p className="mt-5 text-sm text-slate-500">Ajoutez au moins deux ravitaillements avec kilométrage pour calculer la consommation.</p>:<div className="mt-4 space-y-3">{consumption.filter(v=>v.liters_per_100km!==null).map(v=><div key={v.vehicle_id}><div className="mb-1 flex justify-between gap-2 text-sm"><span className="font-semibold">{v.registration}</span><strong>{v.liters_per_100km!.toFixed(1)} L/100 km</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{width:`${Math.min(100,v.liters_per_100km!/30*100)}%`}}/></div><p className="mt-1 text-xs text-slate-400">{v.distance_km.toFixed(0)} km · {v.refuels} pleins pris en compte</p></div>)}</div>}
      </article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Détection des pertes</h2><p className="mt-1 text-xs text-slate-500">Baisse rapide du niveau moteur éteint et véhicule quasi immobile.</p></div><Fuel className="text-amber-600"/></div>
        {!telemetryAvailable?<p className="mt-5 text-sm text-slate-500">Télémétrie carburant indisponible. Vérifiez que la migration 0011 est appliquée et que le tracker envoie fuel_level_pct et engine_on.</p>:losses.length===0?<p className="mt-5 text-sm text-emerald-700">Aucune baisse suspecte détectée dans les dernières données reçues.</p>:<div className="mt-4 space-y-2">{losses.map((loss,i)=><div key={loss.vehicle_id+i} className="rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="font-bold text-amber-900">{loss.registration} · -{loss.drop_pct}%</p><p className="mt-1 text-xs text-amber-800">{loss.message}</p><p className="mt-1 text-[11px] text-amber-700">{new Date(loss.to).toLocaleString("fr-FR")}</p></div>)}</div>}
      </article>
    </section>
    <Modal open={open} title="Enregistrer un plein" description="Saisissez les informations du ravitaillement." onClose={()=>setOpen(false)} size="lg">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">Véhicule *<select required value={vehicleId} onChange={e=>setVehicleId(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal">{vehicles.map(v=><option key={v.id} value={v.id}>{v.registration} · {[v.make,v.model].filter(Boolean).join(" ")}</option>)}</select></label>
        <label className="text-sm font-semibold">Date du plein *<input required type="datetime-local" value={loggedAt} onChange={e=>setLoggedAt(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Volume (litres) *<input required type="number" min="0.1" step="0.01" value={liters} onChange={e=>setLiters(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Prix par litre<input type="number" min="0" step="0.001" value={price} onChange={e=>setPrice(e.target.value)} placeholder="MAD / L" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Kilométrage compteur (km)<input type="number" min="0" step="0.1" value={odometer} onChange={e=>setOdometer(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Niveau après plein (%)<input type="number" min="0" max="100" value={level} onChange={e=>setLevel(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Station<input value={station} onChange={e=>setStation(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold sm:col-span-2">Notes<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <div className="sm:col-span-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-50">{busy?<LoaderCircle className="animate-spin" size={16}/>:<Plus size={16}/>} Enregistrer</button></div>
      </form>
    </Modal>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-bold">Historique des ravitaillements</h2><p className="mt-1 text-xs text-slate-500">Saisie manuelle et données transmises par les trackers compatibles.</p></div><button onClick={()=>void load()} className="rounded-xl border border-slate-200 p-2.5" aria-label="Actualiser"><RefreshCw size={17}/></button></div>
      {loading?<p className="p-10 text-center text-slate-500"><LoaderCircle className="mr-2 inline animate-spin"/>Chargement…</p>:logs.length===0?<p className="p-10 text-center text-slate-500">Aucun plein enregistré.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-4">Véhicule</th><th className="p-4">Date</th><th className="p-4">Volume</th><th className="p-4">Coût</th><th className="p-4">Kilométrage</th><th className="p-4">Source</th></tr></thead><tbody>{logs.map(row=><tr key={row.id} className="border-t border-slate-100"><td className="p-4 font-semibold">{row.vehicles?.registration??"Véhicule"}</td><td className="p-4">{new Date(row.logged_at).toLocaleString("fr-FR")}</td><td className="p-4 font-bold">{Number(row.liters).toFixed(2)} L</td><td className="p-4">{row.total_cost!=null?Number(row.total_cost).toFixed(2):"—"}</td><td className="p-4">{row.odometer_km!=null?Number(row.odometer_km).toLocaleString("fr-FR")+" km":"—"}</td><td className="p-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">{row.source==="tracker"?"Tracker":"Manuel"}</span></td></tr>)}</tbody></table></div>}
    </section>
    <p className="mt-3 text-xs text-slate-400">* La devise des coûts suit la devise utilisée lors de la saisie par votre entreprise.</p>
  </div></main>;
}
