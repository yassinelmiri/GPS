"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Copy, LoaderCircle, Plus, RadioTower, RefreshCw, Link2, Search, Pencil, Trash2, RotateCw, Wifi, WifiOff, Clock3, X } from "lucide-react";
import Modal from "@/components/ui/modal";

type Vehicle = { id: string; registration: string };
type Device = { id: string; imei: string; provider: string; protocol: string | null; last_seen_at: string | null; vehicle: Vehicle | null };
type Filter = "all" | "online" | "stale" | "never";
const endpoint = typeof window !== "undefined" ? `${window.location.origin}/api/gps/ingest` : "/api/gps/ingest";
function connection(device: Device): "online" | "stale" | "never" {
  if (!device.last_seen_at) return "never";
  const age = Date.now() - new Date(device.last_seen_at).getTime();
  if (!Number.isFinite(age) || age > 30 * 60 * 1000) return "stale";
  return "online";
}
function lastSignal(value: string | null) {
  if (!value) return "Aucun signal reçu";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date inconnue" : date.toLocaleString("fr-FR");
}
export default function GpsDevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Device | null>(null);
  const [imei, setImei] = useState("");
  const [provider, setProvider] = useState("Generic GPS");
  const [protocol, setProtocol] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionId, setActionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [token, setToken] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [dr, vr] = await Promise.all([fetch("/api/gps/devices", { cache: "no-store" }), fetch("/api/vehicles", { cache: "no-store" })]);
      const [dd, vd] = await Promise.all([dr.json(), vr.json()]);
      if (!dr.ok) throw new Error(dd.error || "Chargement des appareils impossible.");
      if (!vr.ok) throw new Error(vd.error || "Chargement des véhicules impossible.");
      setDevices(dd.devices ?? []); setVehicles(vd.vehicles ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur de chargement."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => ({
    all: devices.length,
    online: devices.filter(d => connection(d) === "online").length,
    stale: devices.filter(d => connection(d) === "stale").length,
    never: devices.filter(d => connection(d) === "never").length,
  }), [devices]);
  const visible = useMemo(() => devices.filter(d => {
    const state = connection(d);
    const matchesFilter = filter === "all" || state === filter;
    const q = search.trim().toLowerCase();
    return matchesFilter && (!q || [d.imei, d.provider, d.protocol, d.vehicle?.registration].some(v => v?.toLowerCase().includes(q)));
  }), [devices, filter, search]);

  function openCreate() {
    setEditing(null); setImei(""); setProvider("Generic GPS"); setProtocol(""); setVehicleId(""); setError(""); setModalOpen(true);
  }
  function openEdit(d: Device) {
    setEditing(d); setImei(d.imei); setProvider(d.provider); setProtocol(d.protocol || ""); setVehicleId(d.vehicle?.id || ""); setError(""); setModalOpen(true);
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice(""); setToken("");
    try {
      if (editing) {
        const r = await fetch(`/api/gps/devices/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider, protocol, vehicle_id: vehicleId || null }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || "Modification impossible.");
        setNotice("Informations et affectation mises à jour.");
      } else {
        const r = await fetch("/api/gps/devices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ imei, provider, protocol }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || "Création impossible.");
        setToken(d.ingestion_token); setNotice(d.warning || "Appareil enregistré.");
      }
      setModalOpen(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur."); }
    finally { setBusy(false); }
  }
  async function rotateToken(d: Device) {
    if (!window.confirm(`Régénérer le token de ${d.imei} ? L'ancien token sera immédiatement invalidé.`)) return;
    setActionId(d.id); setError(""); setNotice(""); setToken("");
    try {
      const r = await fetch(`/api/gps/devices/${d.id}`, { method: "POST" });
      const data = await r.json(); if (!r.ok) throw new Error(data.error || "Renouvellement impossible.");
      setToken(data.ingestion_token); setNotice("Nouveau token généré. Configurez-le immédiatement dans le traceur.");
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur."); }
    finally { setActionId(""); }
  }
  async function remove(d: Device) {
    if (!window.confirm(`Supprimer l'appareil GPS ${d.imei} ? Il sera détaché du véhicule associé.`)) return;
    setActionId(d.id); setError(""); setNotice("");
    try {
      const r = await fetch(`/api/gps/devices/${d.id}`, { method: "DELETE" }); const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Suppression impossible.");
      setNotice("Appareil supprimé."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur."); }
    finally { setActionId(""); }
  }
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice("Copié dans le presse-papiers."); }
    catch { setError("Copie impossible. Sélectionnez le texte manuellement."); }
  }

  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="mx-auto max-w-6xl">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-extrabold tracking-[.18em] text-red-600">CONNECTIVITÉ TÉLÉMATIQUE</p><h1 className="mt-1 text-3xl font-black text-slate-900">Appareils GPS</h1><p className="mt-1 text-sm text-slate-500">Gérez les traceurs, les tokens et l'état de connexion de votre flotte.</p></div><button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700"><Plus size={17}/> Enregistrer un appareil</button></div>
    {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    {token && <section className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-amber-950">Token d'ingestion — affiché une seule fois</h2><p className="mt-1 text-sm text-amber-800">Copiez-le maintenant et configurez-le dans le traceur. L'ancien token n'est plus valide après un renouvellement.</p></div><button onClick={() => setToken("")} aria-label="Fermer" className="rounded-lg p-1 text-amber-800"><X size={18}/></button></div><div className="mt-3 flex flex-wrap gap-2"><code className="min-w-0 flex-1 break-all rounded-xl border border-amber-200 bg-white p-3 text-xs text-slate-800">{token}</code><button onClick={() => void copy(token)} className="inline-flex items-center gap-2 rounded-xl bg-amber-900 px-4 py-2 text-sm font-bold text-white"><Copy size={15}/> Copier</button></div><div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-amber-900">Endpoint :</span><code className="break-all text-xs text-amber-900">{endpoint}</code><button onClick={() => void copy(endpoint)} className="rounded-lg p-1.5 text-amber-900 hover:bg-amber-100" aria-label="Copier endpoint"><Copy size={14}/></button></div></section>}
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[{k:"all",label:"Tous les appareils",value:counts.all,icon:RadioTower},{k:"online",label:"Connectés",value:counts.online,icon:Wifi},{k:"stale",label:"Sans signal récent",value:counts.stale,icon:Clock3},{k:"never",label:"Jamais connectés",value:counts.never,icon:WifiOff}].map(item=>{const Icon=item.icon;return <button key={item.k} onClick={()=>setFilter(item.k as Filter)} className={"rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 "+(filter===item.k?"border-red-400 ring-2 ring-red-100":"border-slate-200")}><div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-500">{item.label}</span><Icon size={18} className="text-slate-400"/></div><p className="mt-2 text-2xl font-black text-slate-900">{item.value}</p></button>})}
    </div>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 md:p-5"><div><h2 className="font-extrabold text-slate-900">Parc des appareils</h2><p className="mt-1 text-xs text-slate-500">{visible.length} appareil(s) affiché(s) sur {devices.length}</p></div><div className="flex flex-wrap gap-2"><label className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="IMEI, fournisseur, véhicule…" className="w-56 rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-red-400"/></label><button onClick={()=>void load()} className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50" aria-label="Actualiser"><RefreshCw size={17}/></button></div></div>
    {loading?<p className="p-12 text-center text-sm text-slate-500"><LoaderCircle className="mr-2 inline animate-spin"/>Chargement…</p>:visible.length===0?<div className="p-12 text-center"><RadioTower className="mx-auto text-slate-300" size={30}/><p className="mt-3 font-semibold text-slate-700">{devices.length?"Aucun résultat pour ce filtre.":"Aucun appareil GPS enregistré."}</p><p className="mt-1 text-sm text-slate-500">Enregistrez un traceur pour commencer le suivi.</p></div>:<div className="divide-y divide-slate-100">{visible.map(d=>{const state=connection(d);const label=state==="online"?"Connecté":state==="stale"?"Signal ancien":"Jamais connecté";return <article key={d.id} className="flex flex-wrap items-center gap-4 p-4 md:p-5"><span className={"rounded-xl p-3 "+(state==="online"?"bg-emerald-50 text-emerald-600":state==="stale"?"bg-amber-50 text-amber-600":"bg-slate-100 text-slate-500")}><RadioTower size={21}/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-bold text-slate-900">{d.provider}</p><span className={"rounded-full px-2.5 py-1 text-[10px] font-extrabold "+(state==="online"?"bg-emerald-50 text-emerald-700":state==="stale"?"bg-amber-50 text-amber-700":"bg-slate-100 text-slate-600")}>{label}</span></div><p className="mt-1 font-mono text-sm text-slate-600">{d.imei}</p><p className="mt-1 text-xs text-slate-500">{d.protocol||"Protocole non précisé"} · Dernier signal : {lastSignal(d.last_seen_at)}</p></div><div className="min-w-[180px]"><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Véhicule associé</p><p className="text-sm font-semibold text-slate-700">{d.vehicle?.registration||"Non affecté"}</p></div><div className="flex flex-wrap gap-1"><button disabled={actionId===d.id} onClick={()=>openEdit(d)} title="Modifier" aria-label="Modifier l'appareil" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"><Pencil size={15}/></button><button disabled={actionId===d.id} onClick={()=>void rotateToken(d)} title="Renouveler le token" aria-label="Renouveler le token" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700">{actionId===d.id?<LoaderCircle size={15} className="animate-spin"/>:<RotateCw size={15}/>}</button><button disabled={actionId===d.id} onClick={()=>void remove(d)} title="Supprimer" aria-label="Supprimer l'appareil" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"><Trash2 size={15}/></button></div></article>})}</div>}</section>
    <section className="mt-5 rounded-2xl bg-slate-900 p-5 text-white"><div className="flex items-center gap-2"><Link2 size={18} className="text-red-300"/><h2 className="font-bold">Configuration du traceur</h2></div><p className="mt-2 text-sm text-slate-300">Le traceur ou sa passerelle doit envoyer une requête HTTP POST vers l'endpoint ci-dessous, avec le token individuel dans l'en-tête Authorization Bearer et les coordonnées GPS en JSON.</p><div className="mt-3 flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-lg bg-white/10 p-3 text-xs">{endpoint}</code><button onClick={()=>void copy(endpoint)} className="rounded-lg bg-white/10 p-3 hover:bg-white/20" aria-label="Copier endpoint"><Copy size={15}/></button></div><p className="mt-3 text-xs text-slate-400">Les protocoles constructeurs TCP/UDP (ex. GT06) nécessitent une passerelle qui convertit leurs trames vers ce format HTTP JSON.</p></section>
    <Modal open={modalOpen} title={editing?"Modifier l'appareil GPS":"Enregistrer un appareil GPS"} description="Renseignez les informations du traceur et son véhicule associé." onClose={()=>setModalOpen(false)} size="lg"><form onSubmit={save} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">IMEI *<input required disabled={!!editing} inputMode="numeric" pattern="[0-9]{8,32}" value={imei} onChange={e=>setImei(e.target.value)} placeholder="15 chiffres" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-mono font-normal disabled:bg-slate-100"/></label><label className="text-sm font-semibold text-slate-700">Fabricant / fournisseur *<input required minLength={2} maxLength={80} value={provider} onChange={e=>setProvider(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label><label className="text-sm font-semibold text-slate-700">Protocole<input maxLength={80} value={protocol} onChange={e=>setProtocol(e.target.value)} placeholder="GT06, TCP…" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label><label className="text-sm font-semibold text-slate-700">Véhicule<select value={vehicleId} onChange={e=>setVehicleId(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 font-normal"><option value="">Non affecté</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.registration}</option>)}</select></label><div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={()=>setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">Annuler</button><button disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy?<LoaderCircle size={16} className="animate-spin"/>:<Plus size={16}/>} {editing?"Enregistrer":"Créer l'appareil"}</button></div></form></Modal>
  </div></main>;
}
