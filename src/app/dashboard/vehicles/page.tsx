"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CarFront, LoaderCircle, Plus, RefreshCw, Search, Trash2, Pencil, X, FileText, ImagePlus } from "lucide-react";
import Modal from "@/components/ui/modal";
import ConfirmDialog from "@/components/ui/confirm-dialog";

type Vehicle = { id: string; photo_url?: string | null; registration: string; make: string | null; model: string | null; category: string | null; status: "moving" | "stopped" | "offline"; workspace_owner_name?: string | null; assigned_driver_id?: string | null; drivers?: { full_name: string; phone?: string | null } | null };
type Driver = { id: string; full_name: string; phone?: string | null };
const empty = { registration: "", make: "", model: "", category: "", status: "offline" as Vehicle["status"], assigned_driver_id: "" };

export default function VehiclesPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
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
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [response, driverResponse] = await Promise.all([fetch("/api/vehicles", { cache: "no-store" }), fetch("/api/drivers", { cache: "no-store" })]);
      const data = await response.json(); const driverData = await driverResponse.json();
      if (!response.ok) throw new Error(data.error || "Impossible de charger les véhicules.");
      setVehicles(data.vehicles); setDrivers(driverResponse.ok ? (driverData.drivers ?? []) : []);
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
      const vehicleId = editing || data.vehicle?.id;
      if (photoFile && vehicleId) {
        const uploadForm = new FormData();
        uploadForm.append("entity", "vehicles");
        uploadForm.append("id", vehicleId);
        uploadForm.append("photo", photoFile);
        const uploadResponse = await fetch("/api/media/upload", { method: "POST", body: uploadForm });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok) throw new Error(uploadData.error || "Le véhicule est enregistré, mais la photo n'a pas pu être envoyée.");
      }
      setForm(empty); setEditing(null); setPhotoFile(null); setPhotoPreview(""); setModalOpen(false); setNotice(editing ? "Véhicule modifié." : "Véhicule ajouté."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur d'enregistrement."); }
    finally { setBusy(false); }
  }

  function edit(v: Vehicle) {
    setPhotoFile(null); setPhotoPreview(v.photo_url || "");
    setEditing(v.id); setForm({ registration: v.registration, make: v.make || "", model: v.model || "", category: v.category || "", status: v.status, assigned_driver_id: v.assigned_driver_id || "" });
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

  const filtered = vehicles.filter(v => (statusFilter === "all" || v.status === statusFilter) && [v.registration, v.make, v.model, v.category, v.drivers?.full_name].join(" ").toLowerCase().includes(search.toLowerCase()));
  function exportCsv() { const rows = [["Immatriculation","Marque","Modèle","Catégorie","Statut","Conducteur"], ...filtered.map(v => [v.registration,v.make||"",v.model||"",v.category||"",v.status,v.drivers?.full_name||""])]; const csv = "\\uFEFF" + rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(";")).join("\\n"); const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" })); const a = document.createElement("a"); a.href = url; a.download = "traksyla-vehicules.csv"; a.click(); URL.revokeObjectURL(url); }
  const counts = { moving: vehicles.filter(v=>v.status==="moving").length, stopped: vehicles.filter(v=>v.status==="stopped").length, offline: vehicles.filter(v=>v.status==="offline").length };
  const statusLabel = { moving: "En mouvement", stopped: "À l'arrêt", offline: "Hors ligne" };
  const statusClass = { moving: "bg-emerald-50 text-emerald-700", stopped: "bg-amber-50 text-amber-700", offline: "bg-slate-100 text-slate-600" };

  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-6xl mx-auto">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="flex flex-wrap justify-between items-center gap-4 mt-5 mb-6"><div><p className="text-sm text-blue-600 font-bold">GESTION DE FLOTTE</p><h1 className="text-3xl font-extrabold text-slate-900 mt-1">Véhicules</h1><p className="text-slate-500 mt-1">Ajoutez, modifiez et suivez les véhicules de votre entreprise.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => { setForm(empty); setEditing(null); setPhotoFile(null); setPhotoPreview(""); setModalOpen(true); }} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white"><Plus size={17}/> Ajouter un véhicule</button><Link href="/dashboard/vehicle-documents" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 font-bold text-slate-700 hover:border-blue-200 hover:text-blue-700"><FileText size={17}/> Documents & assurances</Link></div></div><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[["Total",vehicles.length,"text-slate-900"],["En mouvement",counts.moving,"text-emerald-600"],["À l’arrêt",counts.stopped,"text-amber-600"],["Hors ligne",counts.offline,"text-slate-500"]].map(([label,value,color])=><div key={label} className="bg-white border border-slate-200 rounded-2xl px-4 py-3"><p className="text-xs text-slate-500">{label}</p><p className={"text-2xl font-extrabold "+color}>{value}</p></div>)}</div></div>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">{notice}</p>}
    <Modal open={modalOpen} title={editing ? "Modifier le véhicule" : "Ajouter un véhicule"} description="Renseignez les informations du véhicule." onClose={() => { setModalOpen(false); setEditing(null); setForm(empty); setPhotoFile(null); setPhotoPreview(""); }} size="lg"><div className="flex items-center gap-3 mb-5"><span className="p-2 rounded-xl bg-blue-50 text-blue-600"><CarFront/></span><div><h2 className="font-bold text-lg">{editing ? "Modifier le véhicule" : "Ajouter un véhicule"}</h2><p className="text-xs text-slate-500">Les champs marqués * sont obligatoires.</p></div></div>
      <form onSubmit={submit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="mb-2 block text-sm font-semibold">Photo réelle du véhicule</label>
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
            {photoPreview ? <img src={photoPreview} alt="Aperçu du véhicule" className="h-24 w-32 rounded-xl border border-slate-200 bg-white object-cover"/> : <div className="flex h-24 w-32 items-center justify-center rounded-xl bg-white text-slate-400"><CarFront size={34}/></div>}
            <div className="min-w-0 flex-1"><label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:border-blue-300"><ImagePlus size={16}/> Choisir une photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>5*1024*1024){setError("La photo ne doit pas dépasser 5 Mo.");e.target.value="";return;}setError("");setPhotoFile(file);setPhotoPreview(URL.createObjectURL(file));}}/></label><p className="mt-2 text-xs text-slate-500">JPG, PNG ou WEBP · 5 Mo maximum. Photo réelle recommandée.</p></div>
            {photoPreview && <button type="button" onClick={()=>{setPhotoFile(null);setPhotoPreview("");}} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Retirer la photo"><X size={18}/></button>}
          </div>
        </div>
        <label className="text-sm font-semibold">Immatriculation *<input required value={form.registration} onChange={e=>setForm({...form,registration:e.target.value.toUpperCase()})} placeholder="Ex. 12345-A-6" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Marque<input value={form.make} onChange={e=>setForm({...form,make:e.target.value})} placeholder="Renault" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Modèle<input value={form.model} onChange={e=>setForm({...form,model:e.target.value})} placeholder="Master" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Catégorie<input value={form.category} onChange={e=>setForm({...form,category:e.target.value})} placeholder="Utilitaire, voiture…" className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Conducteur<select value={form.assigned_driver_id} onChange={e=>setForm({...form,assigned_driver_id:e.target.value})} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"><option value="">Non affecté</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>
        <label className="text-sm font-semibold">Statut<select value={form.status} onChange={e=>setForm({...form,status:e.target.value as Vehicle["status"]})} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal"><option value="offline">Hors ligne</option><option value="stopped">À l'arrêt</option><option value="moving">En mouvement</option></select></label>
        <div className="flex items-end gap-2"><button disabled={busy} className="flex-1 inline-flex justify-center items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold p-3 disabled:opacity-50">{busy?<LoaderCircle className="animate-spin" size={17}/>:<Plus size={17}/>} {editing?"Enregistrer":"Ajouter"}</button>{editing&&<button type="button" onClick={()=>{setEditing(null);setForm(empty);}} className="p-3 rounded-xl border border-slate-200"><X size={18}/></button>}</div>
      </form></Modal>
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"><div className="p-5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3"><div><h2 className="font-bold text-lg">Parc automobile</h2><p className="text-xs text-slate-500 mt-1">Données enregistrées dans Supabase</p></div><div className="flex flex-wrap gap-2"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="border border-slate-200 rounded-xl px-3 py-2 text-sm"><option value="all">Tous les statuts</option><option value="moving">En mouvement</option><option value="stopped">À l’arrêt</option><option value="offline">Hors ligne</option></select><button type="button" onClick={exportCsv} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold">Exporter CSV</button><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher…" className="pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm w-48"/></div><button onClick={()=>void load()} className="p-2.5 rounded-xl border border-slate-200 text-slate-600" aria-label="Actualiser"><RefreshCw size={17}/></button></div></div>
      {loading ? <div className="p-12 text-center text-slate-500"><LoaderCircle className="animate-spin inline mr-2"/>Chargement…</div> : filtered.length===0 ? <div className="p-12 text-center text-slate-500">Aucun véhicule trouvé. Ajoutez votre premier véhicule.</div> : <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50 text-slate-500 text-xs"><tr><th className="p-4">Véhicule</th>{showWorkspaceOwner && <th className="p-4">Administrateur responsable</th>}<th className="p-4">Immatriculation</th><th className="p-4">Catégorie</th><th className="p-4">Conducteur</th><th className="p-4">Statut</th><th className="p-4 text-right">Actions</th></tr></thead><tbody>{filtered.map(v=><tr key={v.id} className="border-t border-slate-100"><td className="p-4"><div className="flex items-center gap-3">{v.photo_url ? <img src={v.photo_url} alt="" className="h-12 w-16 rounded-lg border border-slate-200 object-cover"/> : <span className="flex h-12 w-16 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><CarFront size={22}/></span>}<span className="font-semibold">{[v.make,v.model].filter(Boolean).join(" ") || "Véhicule"}</span></div></td>{showWorkspaceOwner && <td className="p-4"><span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold " + (v.workspace_owner_name === "PROPRIÉTAIRE" ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700")}>{v.workspace_owner_name || "Non attribué"}</span></td>}<td className="p-4 font-mono">{v.registration}</td><td className="p-4 text-slate-500">{v.category || "—"}</td><td className="p-4 text-slate-600">{v.drivers?.full_name || "Non affecté"}</td><td className="p-4"><span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusClass[v.status]}`}>{statusLabel[v.status]}</span></td><td className="p-4"><div className="flex justify-end gap-2"><button onClick={()=>edit(v)} className="p-2 rounded-lg hover:bg-blue-50 text-blue-600" aria-label="Modifier"><Pencil size={16}/></button><button onClick={()=>setDeleteId(v.id)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label="Supprimer"><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div>}
    </section>
  </div><ConfirmDialog open={Boolean(deleteId)} title="Supprimer ce véhicule ?" description="Le véhicule sera définitivement supprimé de votre parc. Cette action ne peut pas être annulée." busy={deleting} onCancel={()=>setDeleteId(null)} onConfirm={()=>void remove()}/></main>;
}
