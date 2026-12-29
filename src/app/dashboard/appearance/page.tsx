"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { ArrowLeft, Palette, Save, LoaderCircle, Eye, Pencil, Plus, Trash2, X, RotateCcw } from "lucide-react";

const colors = ["#dc2626", "#2563eb", "#0f766e", "#7c3aed", "#c2410c", "#be123c", "#334155", "#0891b2", "#15803d"];

type Branding = { dashboard_title: string; dashboard_color: string; logo_url: string | null };

export default function AppearancePage() {
  const [title, setTitle] = useState("TRAKSYLA");
  const [color, setColor] = useState("#dc2626");
  const [logoUrl, setLogoUrl] = useState("");
  const [isCustomized, setIsCustomized] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function apply(settings: Branding, customized: boolean) {
    setTitle(settings.dashboard_title || "TRAKSYLA");
    setColor(settings.dashboard_color || "#dc2626");
    setLogoUrl(settings.logo_url || "");
    setIsCustomized(customized);
  }

  useEffect(() => {
    fetch("/api/dashboard/appearance", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        apply(d.settings, Boolean(d.isCustomized));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur de chargement."))
      .finally(() => setLoading(false));
  }, []);

  function openEditor() {
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true); setError(""); setSuccess("");
    try {
      const r = await fetch("/api/dashboard/appearance", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dashboard_title: title, dashboard_color: color, logo_url: logoUrl.trim() || null }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      apply(d.settings, true);
      window.dispatchEvent(new CustomEvent("fleet-branding-updated", { detail: d.settings }));
      setModalOpen(false);
      setSuccess("Votre identité visuelle a été enregistrée. Les agents rattachés à votre compte la verront aussi.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setSaving(false);
    }
  }

  async function removeBranding() {
    setDeleting(true); setError(""); setSuccess("");
    try {
      const r = await fetch("/api/dashboard/appearance", { method: "DELETE" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      apply(d.settings, false);
      window.dispatchEvent(new CustomEvent("fleet-branding-updated", { detail: d.settings }));
      setModalOpen(false);
      setConfirmDelete(false);
      setSuccess("L’identité personnalisée a été supprimée. Le style par défaut est rétabli.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Suppression impossible.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft size={16}/> Retour au dashboard</Link>
        <div className="mb-6 mt-5">
          <p className="fleet-accent-text text-xs font-bold tracking-widest">IDENTITÉ DE VOTRE ESPACE</p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Personnaliser le dashboard</h1>
          <p className="mt-1 text-slate-500">Chaque Administrateur possède son identité. Ses Agents héritent automatiquement de son logo et de sa couleur.</p>
        </div>
        {error && !modalOpen && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {success && <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5 md:p-6">
            <div className="flex items-center gap-3">
              <span className="rounded-2xl p-3 text-white shadow-sm" style={{ backgroundColor: color }}><Palette size={23}/></span>
              <div><h2 className="font-extrabold text-slate-900">Votre identité visuelle</h2><p className="mt-1 text-xs text-slate-500">{isCustomized ? "Une identité personnalisée est active." : "Le style par défaut TRAKSYLA est actuellement actif."}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={openEditor} disabled={loading} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50" style={{ backgroundColor: color }}>
                {isCustomized ? <Pencil size={16}/> : <Plus size={16}/>}
                {isCustomized ? "Modifier l’identité" : "Ajouter une identité"}
              </button>
              {isCustomized && <button onClick={()=>setConfirmDelete(true)} disabled={deleting || loading} className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"><Trash2 size={16}/>Supprimer</button>}
            </div>
          </div>

          <div className="grid gap-6 p-5 md:grid-cols-[1.2fr_.8fr] md:p-6">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">Aperçu de votre espace</p>
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="flex items-center gap-3 p-4 text-white" style={{ backgroundColor: color }}>
                  {logoUrl ? <img src={logoUrl} alt="Logo" className="h-11 w-11 rounded-xl bg-white object-contain p-1"/> : <span className="rounded-xl bg-white/20 p-2"><Palette size={20}/></span>}
                  <span><strong className="block truncate font-black">{title || "TRAKSYLA"}</strong><small className="text-[10px] font-bold tracking-[.2em]">FLEET MANAGEMENT</small></span>
                </div>
                <div className="bg-slate-50 p-5">
                  <p className="text-xs text-slate-500">Espace entreprise</p><h3 className="mt-2 text-xl font-extrabold text-slate-900">{title || "TRAKSYLA"}</h3>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-slate-100 bg-white p-3"><p className="text-xs text-slate-500">Véhicules</p><b className="text-2xl text-slate-900">24</b></div>
                    <div className="rounded-xl border border-slate-100 bg-white p-3"><p className="text-xs text-slate-500">En mouvement</p><b className="text-2xl text-slate-900">18</b></div>
                  </div>
                  <div className="mt-3 rounded-lg p-3 text-center text-xs font-bold text-white" style={{ backgroundColor: color }}>Action principale</div>
                </div>
              </div>
            </div>
            <aside className="rounded-2xl bg-slate-50 p-5">
              <h3 className="font-bold text-slate-800">Gestion de l’identité</h3>
              <ul className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
                <li className="flex gap-2"><span className="font-bold text-emerald-600">✓</span> Logo et nom propres à votre compte.</li>
                <li className="flex gap-2"><span className="font-bold text-emerald-600">✓</span> Couleur appliquée à votre espace.</li>
                <li className="flex gap-2"><span className="font-bold text-emerald-600">✓</span> Vos Agents héritent automatiquement de votre identité.</li>
                <li className="flex gap-2"><span className="font-bold text-emerald-600">✓</span> Le PROPRIÉTAIRE conserve sa propre identité indépendante.</li>
              </ul>
            </aside>
          </div>
        </section>
      </div>

      <ConfirmDialog open={confirmDelete} title="Supprimer l’identité personnalisée ?" description="Le logo et les couleurs personnalisés seront supprimés et le style par défaut sera rétabli." busy={deleting} onCancel={()=>setConfirmDelete(false)} onConfirm={()=>void removeBranding()}/>
      {modalOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm" onMouseDown={e=>{if(e.target===e.currentTarget)setModalOpen(false);}}>
        <section role="dialog" aria-modal="true" aria-labelledby="branding-modal-title" className="my-auto w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Personnalisation</p><h2 id="branding-modal-title" className="mt-1 text-xl font-extrabold text-slate-900">{isCustomized ? "Modifier l’identité" : "Ajouter une identité"}</h2></div>
            <button type="button" onClick={()=>setModalOpen(false)} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Fermer"><X size={20}/></button>
          </div>
          <form onSubmit={save} className="space-y-5 p-5">
            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <label className="block text-sm font-semibold text-slate-700">Nom affiché
              <input required minLength={2} maxLength={70} value={title} onChange={e=>setTitle(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Ex. Société Atlas"/>
            </label>
            <label className="block text-sm font-semibold text-slate-700">URL publique du logo
              <input type="url" value={logoUrl} onChange={e=>setLogoUrl(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="https://.../logo.png"/>
              <span className="mt-1 block text-xs font-normal text-slate-400">Formats conseillés : PNG, JPG ou SVG.</span>
            </label>
            <div>
              <p className="mb-3 text-sm font-semibold text-slate-700">Couleur principale</p>
              <div className="flex flex-wrap gap-3">{colors.map(c=><button key={c} type="button" aria-label={"Choisir "+c} aria-pressed={color.toLowerCase()===c} onClick={()=>setColor(c)} className={"h-9 w-9 rounded-full border-4 border-white shadow-sm "+(color.toLowerCase()===c?"ring-2 ring-slate-900 ring-offset-2":"")} style={{backgroundColor:c}}/>)}</div>
              <label className="mt-4 block text-xs font-medium text-slate-500">Code HEX
                <input value={color} onChange={e=>setColor(e.target.value)} pattern="^#[0-9a-fA-F]{6}$" required className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-mono text-sm outline-none focus:border-blue-500"/>
              </label>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl text-white" style={{backgroundColor:color}}>{logoUrl?<img src={logoUrl} alt="Aperçu du logo" className="h-full w-full bg-white object-contain"/>:<Eye size={20}/>}</div>
              <div className="min-w-0"><p className="truncate font-bold text-slate-800">{title || "Nom de votre espace"}</p><p className="text-xs text-slate-500">Aperçu en direct</p></div>
              <span className="ml-auto h-2.5 w-2.5 rounded-full" style={{backgroundColor:color}}/>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-between">
              {isCustomized ? <button type="button" onClick={()=>void removeBranding()} disabled={deleting || saving} className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"><RotateCcw size={16}/>{deleting?"Suppression…":"Supprimer l’identité"}</button> : <span/>}
              <div className="flex gap-2"><button type="button" onClick={()=>setModalOpen(false)} className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">Annuler</button><button disabled={saving || deleting} className="flex-1 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm hover:brightness-110 disabled:opacity-50" style={{backgroundColor:color}}>{saving?<LoaderCircle className="mr-2 inline animate-spin" size={16}/>:<Save className="mr-2 inline" size={16}/>}Enregistrer</button></div>
            </div>
          </form>
        </section>
      </div>}
    </main>
  );
}
