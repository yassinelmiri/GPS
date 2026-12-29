"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CarFront, LoaderCircle, Plus, RefreshCw, Search, Trash2, Pencil, X } from "lucide-react";
import Modal from "@/components/ui/modal";
import ConfirmDialog from "@/components/ui/confirm-dialog";

type Vehicle = { id: string; registration: string; make: string | null; model: string | null; category: string | null; status: "moving" | "stopped" | "offline"; workspace_owner_name?: string | null };
const empty = { registration: "", make: "", model: "", category: "", status: "offline" as Vehicle["status"] };

export default function VehiclesPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [showWorkspaceOwner, setShowWorkspaceOwner] = useState(false);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/vehicles", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible de charger les véhicules.");
      setVehicles(data.vehicles);
      setShowWorkspaceOwner(Boolean(data.showWorkspaceOwner));
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur de chargement."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(editing ? `/api/vehicles/${editing}` : "/api/vehicles", {
        method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Enregistrement impossible.");
      setForm(empty); setEditing(null); setModalOpen(false); setNotice(editing ? "Véhicule modifié." : "Véhicule ajouté."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur d'enregistrement."); }
    finally { setBusy(false); }
  }

  function edit(v: Vehicle) {
    setEditing(v.id); setForm({ registration: v.registration, make: v.make || "", model: v.model || "", category: v.category || "", status: v.status });
    setModalOpen(true);
  }

  async function remove() {
    if (!deleteId) return;
    setDeleting(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/vehicles/${deleteId}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Suppression impossible.");
      setDeleteId(null); setNotice("Véhicule supprimé."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur de suppression."); }
    finally { setDeleting(false); }
  }

  const filtered = vehicles.filter(v => [v.registration, v.make, v.model, v.category].join(" ").toLowerCase().includes(search.toLowerCase()));
  const statusLabel = { moving: "En mouvement", stopped: "À l'arrêt", offline: "Hors ligne" };
  const statusClass = { moving: "bg-emerald-50 text-emerald-700", stopped: "bg-amber-50 text-amber-700", offline: "bg-slate-100 text-slate-600" };

  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-6xl mx-auto">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="flex flex-wrap justify-between items-center gap-4 mt-5 mb-6"><div><p className="text-sm text-blue-600 font-bold">GESTION DE FLOTTE</p><h1 className="text-3xl font-extrabold text-slate-900 mt-1">Véhicules</h1><p className="text-slate-500 mt-1">Ajoutez, modifiez et suivez les véhicules de votre entreprise.</p><button type="button" onClick={() => { setForm(empty); setEditing(null); setModalOpen(true); }} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white"><Plus size={17}/> Ajouter un véhicule</button></div><div className="bg-white border border-slate-200 rounded-2xl px-5 py-3"><p className="text-xs text-slate-500">Total véhicules</p><p className="text-2xl font-extrabold">{vehicles.length}</p></div></div>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">{notice}</p>}
    <Modal open={modalOpen} title={editing ? "Modifier le véhicule" : "Ajouter un véhicule"} description="Renseignez les informations du véhicule." onClose={() => { setModalOpen(false); setEditing(null); setForm(empty); }} size="lg"><div className="flex items-center gap-3 mb-5"><span className="p-2 rounded-xl bg-blue-50 text-blue-600"><CarFront/></span><div><h2 className="font-bold text-lg">{editing ? "Modifier le véhicule" : "Ajouter un véhicule"}</h2><p className="text-xs text-slate-500">Les champs marqués * sont obligatoires.</p></div></div>
      <form onSubmit={submit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <label className="text-sm font-semibold">Immatriculation *<input required value={form.registration} onChange={e=>setForm({...form,registration:e.target.value.toUpperCase()})} placeholder="Ex. 12345-A-6" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Marque<input value={form.make} onChange={e=>setForm({...form,make:e.target.value})} placeholder="Renault" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Modèle<input value={form.model} onChange={e=>setForm({...form,model:e.target.value})} placeholder="Master" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Catégorie<input value={form.category} onChange={e=>setForm({...form,category:e.target.value})} placeholder="Utilitaire, voiture…" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Statut<select value={form.status} onChange={e=>setForm({...form,status:e.target.value as Vehicle["status"]})} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"><option value="offline">Hors ligne</option><option value="stopped">À l'arrêt</option><option value="moving">En mouvement</option></select></label>
        <div className="flex items-end gap-2"><button disabled={busy} className="flex-1 inline-flex justify-center items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold p-3 disabled:opacity-50">{busy?<LoaderCircle className="animate-spin" size={17}/>:<Plus size={17}/>} {editing?"Enregistrer":"Ajouter"}</button>{editing&&<button type="button" onClick={()=>{setEditing(null);setForm(empty);}} className="p-3 rounded-xl border border-slate-200"><X size={18}/></button>}</div>
      </form></Modal>
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"><div className="p-5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3"><div><h2 className="font-bold text-lg">Parc automobile</h2><p className="text-xs text-slate-500 mt-1">Données enregistrées dans Supabase</p></div><div className="flex gap-2"><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher…" className="pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm w-48"/></div><button onClick={()=>void load()} className="p-2.5 rounded-xl border border-slate-200 text-slate-600" aria-label="Actualiser"><RefreshCw size={17}/></button></div></div>
      {loading ? <div className="p-12 text-center text-slate-500"><LoaderCircle className="animate-spin inline mr-2"/>Chargement…</div> : filtered.length===0 ? <div className="p-12 text-center text-slate-500">Aucun véhicule trouvé. Ajoutez votre premier véhicule.</div> : <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50 text-slate-500 text-xs"><tr><th className="p-4">Véhicule</th>{showWorkspaceOwner && <th className="p-4">Administrateur responsable</th>}<th className="p-4">Immatriculation</th><th className="p-4">Catégorie</th><th className="p-4">Statut</th><th className="p-4 text-right">Actions</th></tr></thead><tbody>{filtered.map(v=><tr key={v.id} className="border-t border-slate-100"><td className="p-4 font-semibold">{[v.make,v.model].filter(Boolean).join(" ") || "Véhicule"} </td>{showWorkspaceOwner && <td className="p-4"><span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold " + (v.workspace_owner_name === "PROPRIÉTAIRE" ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700")}>{v.workspace_owner_name || "Non attribué"}</span></td>}<td className="p-4 font-mono">{v.registration}</td><td className="p-4 text-slate-500">{v.category || "—"}</td><td className="p-4"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusClass[v.status]}`}>{statusLabel[v.status]}</span></td><td className="p-4"><div className="flex justify-end gap-2"><button onClick={()=>edit(v)} className="p-2 rounded-lg hover:bg-blue-50 text-blue-600" aria-label="Modifier"><Pencil size={16}/></button><button onClick={()=>setDeleteId(v.id)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label="Supprimer"><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div>}
    </section>
  </div><ConfirmDialog open={Boolean(deleteId)} title="Supprimer ce véhicule ?" description="Le véhicule sera définitivement supprimé de votre parc. Cette action ne peut pas être annulée." busy={deleting} onCancel={()=>setDeleteId(null)} onConfirm={()=>void remove()}/></main>;
}
