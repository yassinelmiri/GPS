"use client";

import { FormEvent,useCallback,useEffect,useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft,MapPinned,Plus,RefreshCw,LoaderCircle,Trash2,CircleDot,ShieldCheck } from "lucide-react";
import Modal from "@/components/ui/modal";
import ConfirmDialog from "@/components/ui/confirm-dialog";

const GeofenceMapPicker = dynamic(() => import("@/components/gps/geofence-map-picker"), { ssr: false, loading: () => <div className="h-[330px] grid place-items-center rounded-2xl border border-slate-200 text-sm text-slate-500">Chargement de la carte…</div> });

type Shape={type:"circle";center:{latitude:number;longitude:number};radius_m:number};
type Geofence={id:string;name:string;shape:Shape;created_at:string};
export default function GeofencesPage(){
 const [items,setItems]=useState<Geofence[]>([]); const [modalOpen,setModalOpen]=useState(false); const [deleteId,setDeleteId]=useState<string|null>(null); const [deleting,setDeleting]=useState(false);
 const [name,setName]=useState("");const [latitude,setLatitude]=useState("33.5731");const [longitude,setLongitude]=useState("-7.5898");const [radius,setRadius]=useState("500");
 const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{setLoading(true);setError("");try{const r=await fetch("/api/geofences",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Chargement impossible.");setItems(d.geofences||[]);}catch(e){setError(e instanceof Error?e.message:"Erreur.");}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");setNotice("");try{const r=await fetch("/api/geofences",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,shape:{type:"circle",center:{latitude:Number(latitude),longitude:Number(longitude)},radius_m:Number(radius)}})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Création impossible.");setName("");setLatitude("33.5731");setLongitude("-7.5898");setRadius("500");setModalOpen(false);setNotice("Zone géographique créée.");await load();}catch(e){setError(e instanceof Error?e.message:"Erreur.");}finally{setBusy(false);}}
 async function remove(){if(!deleteId)return;setDeleting(true);setError("");try{const r=await fetch("/api/geofences/"+deleteId,{method:"DELETE"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Suppression impossible.");setItems(old=>old.filter(x=>x.id!==deleteId));setDeleteId(null);setNotice("Zone supprimée.");}catch(e){setError(e instanceof Error?e.message:"Erreur.");}finally{setDeleting(false);}}
 return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-5xl mx-auto"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
 <div className="mt-5 mb-6"><p className="text-sm font-bold text-blue-600">SÉCURITÉ & AUTOMATISATION</p><h1 className="text-3xl font-extrabold mt-1">Zones géographiques</h1><p className="text-slate-500 mt-1">Définissez des périmètres et recevez une alerte quand un véhicule entre ou sort.</p><button type="button" onClick={()=>setModalOpen(true)} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white"><Plus size={17}/> Créer une zone</button></div>
 {error&&<p role="alert" className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</p>}{notice&&<p className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">{notice}</p>}
 <Modal open={modalOpen} title="Créer une zone circulaire" description="Choisissez directement le centre sur la carte et ajustez le rayon." onClose={()=>setModalOpen(false)} size="xl">
 <form onSubmit={submit} className="space-y-4">
  <label className="block text-sm font-semibold">Nom de la zone *<input required minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Dépôt principal" className="mt-1.5 w-full border border-slate-200 rounded-xl p-3 font-normal"/></label>
  <GeofenceMapPicker latitude={Number(latitude)} longitude={Number(longitude)} radius={Number(radius)} onChange={(lat,lng)=>{setLatitude(String(lat));setLongitude(String(lng));}}/>
  <div className="grid gap-3 sm:grid-cols-2">
   <div className="rounded-xl border border-slate-200 p-3"><p className="text-xs font-semibold text-slate-500 mb-2">CENTRE SÉLECTIONNÉ</p><p className="font-mono text-sm">{latitude}, {longitude}</p><p className="mt-1 text-xs text-slate-400">Latitude · Longitude</p></div>
   <label className="block text-sm font-semibold">Rayon : {Number(radius).toLocaleString("fr-FR")} m<input type="range" min="50" max="10000" step="50" value={radius} onChange={e=>setRadius(e.target.value)} className="mt-3 w-full accent-blue-600"/><div className="flex items-center justify-between text-xs text-slate-400"><span>50 m</span><span>10 km</span></div><input aria-label="Rayon en mètres" required type="number" min="50" max="100000" step="1" value={radius} onChange={e=>setRadius(e.target.value)} className="mt-2 w-full border border-slate-200 rounded-xl p-2.5 font-normal"/></label>
  </div>
  <div className="flex justify-end gap-2"><button type="button" onClick={()=>setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-3 font-semibold">Annuler</button><button disabled={busy} className="inline-flex items-center gap-2 bg-blue-600 text-white rounded-xl px-5 py-3 font-bold disabled:opacity-50">{busy?<LoaderCircle className="animate-spin" size={16}/>:<Plus size={16}/>} Créer la zone</button></div>
 </form>
</Modal>
 <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"><div className="p-5 border-b border-slate-100 flex justify-between items-center"><div><h2 className="font-bold text-lg">Zones configurées</h2><p className="text-xs text-slate-500 mt-1">Détection automatique à la réception de positions GPS.</p></div><button onClick={()=>void load()} className="p-2.5 border border-slate-200 rounded-xl" aria-label="Actualiser"><RefreshCw size={17}/></button></div>
 {loading?<p className="p-10 text-center text-slate-500"><LoaderCircle className="animate-spin inline mr-2"/>Chargement…</p>:items.length===0?<p className="p-10 text-center text-slate-500">Aucune zone. Créez votre premier périmètre.</p>:<div className="divide-y divide-slate-100">{items.map(item=><article key={item.id} className="p-5 flex flex-wrap items-center gap-4"><span className="p-3 rounded-xl bg-indigo-50 text-indigo-600"><CircleDot/></span><div className="flex-1 min-w-0"><h3 className="font-bold">{item.name}</h3><p className="text-xs text-slate-500 mt-1">{item.shape?.center?.latitude}, {item.shape?.center?.longitude} · Rayon {item.shape?.radius_m} m</p><p className="text-xs text-slate-400 mt-1">Créée le {new Date(item.created_at).toLocaleDateString("fr-FR")}</p></div><span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full px-3 py-1.5"><ShieldCheck size={14}/> Active</span><button onClick={()=>setDeleteId(item.id)} className="p-2 rounded-lg text-red-600 hover:bg-red-50" aria-label="Supprimer la zone"><Trash2 size={17}/></button></article>)}</div>}</section>
 <p className="text-xs text-slate-500 mt-4">Important : les alertes entrée/sortie sont déclenchées uniquement lorsqu'un appareil envoie une nouvelle position GPS. Les positions doivent être envoyées régulièrement pour éviter de manquer un passage.</p>
 </div><ConfirmDialog open={Boolean(deleteId)} title="Supprimer cette zone ?" description="La zone géographique sera définitivement supprimée de votre espace." busy={deleting} onCancel={()=>setDeleteId(null)} onConfirm={()=>void remove()}/></main>;
}
