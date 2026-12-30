"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft, FileText, UploadCloud, RefreshCw, LoaderCircle, Search, ShieldCheck,
  AlertTriangle, Clock3, ExternalLink, Trash2, CalendarDays, CarFront, X
} from "lucide-react";

type Vehicle = { id: string; registration: string; make: string | null; model: string | null };
type Document = {
  id: string; category: string; label: string; file_name: string; mime_type: string;
  file_size_bytes: number; expiry_date: string | null; reminder_days: number[];
  created_at: string; signed_url: string | null;
};
const categories = [
  { value: "insurance", label: "Assurance" },
  { value: "registration", label: "Carte grise" },
  { value: "technical_inspection", label: "Visite technique" },
  { value: "permit", label: "Autorisation / Permis" },
  { value: "other", label: "Autre document" },
];
const today = () => new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const formatDate = (value: string) => new Date(value + "T00:00:00").toLocaleDateString("fr-FR");
const formatSize = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
function expiryState(date: string | null) {
  if (!date) return { label: "Sans échéance", tone: "slate", days: null as number | null };
  const days = Math.ceil((new Date(date + "T00:00:00").getTime() - new Date(today() + "T00:00:00").getTime()) / 86400000);
  if (days < 0) return { label: `Expiré depuis ${Math.abs(days)} j`, tone: "red", days };
  if (days === 0) return { label: "Expire aujourd'hui", tone: "red", days };
  if (days <= 30) return { label: `Expire dans ${days} j`, tone: "amber", days };
  return { label: `Valide jusqu'au ${formatDate(date)}`, tone: "emerald", days };
}

export default function VehicleDocumentsPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [documents, setDocuments] = useState<Document[]>([]);
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState("insurance");
  const [expiryDate, setExpiryDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadVehicles = useCallback(async () => {
    const response = await fetch("/api/vehicles", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Chargement des véhicules impossible.");
    setVehicles(data.vehicles ?? []);
    if (!vehicleId && data.vehicles?.[0]) setVehicleId(data.vehicles[0].id);
  }, [vehicleId]);

  const loadDocuments = useCallback(async () => {
    if (!vehicleId) { setDocuments([]); return; }
    const response = await fetch(`/api/vehicles/${vehicleId}/documents`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Chargement des documents impossible.");
    setDocuments(data.documents ?? []);
  }, [vehicleId]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { await loadVehicles(); } catch (e) { setError(e instanceof Error ? e.message : "Erreur."); }
    finally { setLoading(false); }
  }, [loadVehicles]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    let active = true;
    if (!vehicleId) { setDocuments([]); return; }
    setLoading(true);
    fetch(`/api/vehicles/${vehicleId}/documents`, { cache: "no-store" })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Chargement impossible."); return d; })
      .then(d => { if (active) { setDocuments(d.documents ?? []); setError(""); } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "Erreur."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [vehicleId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!vehicleId || !file) { setError("Sélectionnez un véhicule et un fichier."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const body = new FormData();
      body.set("file", file); body.set("label", label.trim()); body.set("category", category);
      body.set("expiry_date", expiryDate);
      const response = await fetch(`/api/vehicles/${vehicleId}/documents`, { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Envoi impossible.");
      setLabel(""); setExpiryDate(""); setFile(null);
      const picker = document.getElementById("vehicle-document-file") as HTMLInputElement | null;
      if (picker) picker.value = "";
      setNotice("Document ajouté avec succès.");
      await loadDocuments();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur d'envoi."); }
    finally { setBusy(false); }
  }

  async function remove(item: Document) {
    if (!window.confirm(`Supprimer « ${item.label} » ?`)) return;
    setDeleting(item.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/vehicles/${vehicleId}/documents/${item.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Suppression impossible.");
      setDocuments(old => old.filter(doc => doc.id !== item.id));
      setNotice(data.warning || "Document supprimé.");
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur."); }
    finally { setDeleting(null); }
  }

  const filtered = useMemo(() => documents.filter(d => [d.label, d.file_name, categories.find(c => c.value === d.category)?.label].join(" ").toLowerCase().includes(query.toLowerCase())), [documents, query]);
  const expired = documents.filter(d => expiryState(d.expiry_date).tone === "red").length;
  const expiring = documents.filter(d => expiryState(d.expiry_date).tone === "amber").length;
  const selected = vehicles.find(v => v.id === vehicleId);

  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="mx-auto max-w-6xl">
    <Link href="/dashboard/vehicles" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Gestion des véhicules</Link>
    <div className="mt-5 mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm font-bold tracking-wide text-blue-600">GESTION ADMINISTRATIVE</p><h1 className="mt-1 text-3xl font-extrabold text-slate-900">Documents véhicules</h1><p className="mt-1 text-slate-500">Assurances, cartes grises, contrôles techniques et dates d'expiration.</p></div>
      <button onClick={() => { void load(); if (vehicleId) void loadDocuments(); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600"><RefreshCw size={16}/> Actualiser</button>
    </div>
    {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <article className="rounded-2xl border border-slate-200 bg-white p-4"><p className="flex items-center gap-2 text-xs font-semibold text-slate-500"><FileText size={15}/> Documents enregistrés</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{documents.length}</p></article>
      <article className="rounded-2xl border border-red-100 bg-white p-4"><p className="flex items-center gap-2 text-xs font-semibold text-red-600"><AlertTriangle size={15}/> Expirés / à échéance</p><p className="mt-2 text-2xl font-extrabold text-red-600">{expired}</p></article>
      <article className="rounded-2xl border border-amber-100 bg-white p-4"><p className="flex items-center gap-2 text-xs font-semibold text-amber-600"><Clock3 size={15}/> À renouveler sous 30 jours</p><p className="mt-2 text-2xl font-extrabold text-amber-600">{expiring}</p></article>
    </div>
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-3"><span className="rounded-xl bg-blue-50 p-3 text-blue-600"><UploadCloud size={20}/></span><div><h2 className="font-bold text-slate-900">Ajouter un document</h2><p className="text-xs text-slate-500">Fichier privé, accessible uniquement aux membres autorisés de l'espace.</p></div></div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm font-semibold text-slate-700 lg:col-span-1">Véhicule<select required value={vehicleId} onChange={e => setVehicleId(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 font-normal"><option value="">Choisir…</option>{vehicles.map(v => <option key={v.id} value={v.id}>{v.registration} · {[v.make,v.model].filter(Boolean).join(" ")}</option>)}</select></label>
        <label className="text-sm font-semibold text-slate-700">Type<select value={category} onChange={e => setCategory(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 font-normal">{categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
        <label className="text-sm font-semibold text-slate-700">Nom du document<input required minLength={2} maxLength={120} value={label} onChange={e => setLabel(e.target.value)} placeholder="Assurance 2027" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold text-slate-700">Date d'expiration<input type="date" min="2000-01-01" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold text-slate-700">Fichier (10 Mo max)<input id="vehicle-document-file" required type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)} className="mt-1.5 block w-full text-xs font-normal file:mr-2 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-semibold file:text-blue-700"/></label>
        <div className="flex items-end sm:col-span-2 lg:col-span-5"><button disabled={busy || !vehicles.length} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50">{busy ? <LoaderCircle size={17} className="animate-spin"/> : <UploadCloud size={17}/>} {busy ? "Envoi en cours…" : "Ajouter le document"}</button><p className="ml-3 self-center text-xs text-slate-400">PDF, JPG, PNG, WEBP · 10 Mo maximum</p></div>
      </form>
    </section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-bold text-slate-900">Documents enregistrés</h2><p className="mt-1 text-xs text-slate-500">{selected ? `${selected.registration} · ${[selected.make,selected.model].filter(Boolean).join(" ")}` : "Sélectionnez un véhicule"}</p></div><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher un document…" className="w-64 rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm"/></div></div>
      {loading ? <p className="p-10 text-center text-slate-500"><LoaderCircle className="mr-2 inline animate-spin"/>Chargement…</p> : !vehicleId ? <p className="p-10 text-center text-slate-500">Ajoutez d'abord un véhicule.</p> : filtered.length === 0 ? <div className="p-10 text-center"><CarFront size={28} className="mx-auto text-slate-300"/><p className="mt-2 font-semibold text-slate-600">Aucun document pour ce véhicule</p><p className="mt-1 text-sm text-slate-400">Ajoutez l'assurance ou un document administratif.</p></div> : <div className="divide-y divide-slate-100">{filtered.map(doc => { const state = expiryState(doc.expiry_date); const tone = state.tone === "red" ? "bg-red-50 text-red-700" : state.tone === "amber" ? "bg-amber-50 text-amber-700" : state.tone === "emerald" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"; return <article key={doc.id} className="flex flex-wrap items-center gap-4 p-4 hover:bg-slate-50/70"><span className="rounded-xl bg-blue-50 p-3 text-blue-600"><FileText size={20}/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-900">{doc.label}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{categories.find(c => c.value === doc.category)?.label ?? "Autre"}</span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{state.label}</span></div><p className="mt-1 truncate text-xs text-slate-500">{doc.file_name} · {formatSize(doc.file_size_bytes)} · Ajouté le {new Date(doc.created_at).toLocaleDateString("fr-FR")}</p></div><div className="flex items-center gap-2">{doc.signed_url && <a href={doc.signed_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><ExternalLink size={15}/> Ouvrir</a>}<button disabled={deleting === doc.id} onClick={() => void remove(doc)} aria-label="Supprimer le document" className="rounded-xl bg-red-50 p-2.5 text-red-600 hover:bg-red-100 disabled:opacity-50">{deleting === doc.id ? <LoaderCircle size={16} className="animate-spin"/> : <Trash2 size={16}/>}</button></div></article>; })}</div>}
    </section>
    <p className="mt-4 flex items-center gap-2 text-xs text-slate-400"><ShieldCheck size={14}/> Les fichiers sont conservés dans un bucket privé Supabase et servis via des liens temporaires.</p>
  </div></main>;
}
