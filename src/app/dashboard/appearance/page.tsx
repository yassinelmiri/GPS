"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Palette, Save, LoaderCircle, Eye } from "lucide-react";

const colors = ["#dc2626", "#2563eb", "#0f766e", "#7c3aed", "#c2410c", "#be123c", "#334155", "#0891b2", "#15803d"];

export default function AppearancePage() {
  const [title, setTitle] = useState("TRAKSYLA");
  const [color, setColor] = useState("#dc2626");
  const [logoUrl, setLogoUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    fetch("/api/dashboard/appearance", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setTitle(d.settings.dashboard_title || "TRAKSYLA");
        setColor(d.settings.dashboard_color || "#dc2626");
        setLogoUrl(d.settings.logo_url || "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur de chargement."))
      .finally(() => setLoading(false));
  }, []);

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
      setTitle(d.settings.dashboard_title);
      setColor(d.settings.dashboard_color);
      setLogoUrl(d.settings.logo_url || "");
      window.dispatchEvent(new CustomEvent("fleet-branding-updated", { detail: d.settings }));
      setSuccess("Votre identité visuelle personnelle a été enregistrée. Les agents rattachés à votre compte la verront aussi.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Retour au dashboard</Link>
        <div className="mb-6 mt-5">
          <p className="fleet-accent-text text-xs font-bold tracking-widest">IDENTITÉ DE VOTRE ESPACE</p>
          <h1 className="mt-1 text-3xl font-extrabold">Personnaliser le dashboard</h1>
          <p className="mt-1 text-slate-500">Le titre remplace le nom affiché dans le logo TRAKSYLA. La couleur est appliquée aux éléments principaux de toutes les pages.</p>
        </div>
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {success && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}
        <form onSubmit={save} className="grid gap-5 md:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2"><Palette className="fleet-accent-text"/><h2 className="font-extrabold">Paramètres visuels</h2></div>
            <label className="block text-sm font-semibold">Titre du dashboard
              <input disabled={loading} required minLength={2} maxLength={70} value={title} onChange={e => setTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal" placeholder="Ex. TRAKSYLA"/>
            </label>
            <label className="block text-sm font-semibold">URL du logo
              <input disabled={loading} type="url" value={logoUrl} onChange={e => setLogoUrl(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal" placeholder="https://.../mon-logo.png"/>
              <span className="mt-1 block text-xs font-normal text-slate-400">Ajoutez le lien public de votre logo (PNG, JPG ou SVG).</span>
            </label>
            <div>
              <p className="mb-2 text-sm font-semibold">Couleur principale</p>
              <div className="flex flex-wrap gap-3">{colors.map(c => <button key={c} type="button" aria-label={"Choisir " + c} aria-pressed={color.toLowerCase() === c} onClick={() => setColor(c)} className={"h-9 w-9 rounded-full border-4 " + (color.toLowerCase() === c ? "border-white ring-2 ring-offset-2 ring-offset-[#141319]" : "border-white/20")} style={{ backgroundColor: c }}/>)}</div>
              <label className="mt-4 block text-xs text-slate-500">Code HEX
                <input value={color} onChange={e => setColor(e.target.value)} pattern="^#[0-9a-fA-F]{6}$" className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-mono text-sm"/>
              </label>
            </div>
            <button disabled={saving || loading} className="w-full rounded-xl p-3 font-bold text-white disabled:opacity-50" style={{ backgroundColor: color }}>
              {saving ? <LoaderCircle className="mr-2 inline animate-spin"/> : <Save className="mr-2 inline" size={16}/>}Enregistrer
            </button>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center gap-2"><Eye className="text-slate-500"/><h2 className="font-extrabold">Aperçu du logo et du dashboard</h2></div>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <div className="flex items-center gap-3 p-4 text-white" style={{ backgroundColor: color }}>
                {logoUrl ? <img src={logoUrl} alt="Logo" className="h-11 w-11 rounded-xl bg-white object-contain p-1"/> : <span className="rounded-xl bg-white/20 p-2"><Palette size={20}/></span>}
                <span><strong className="block truncate font-black">{title || "TRAKSYLA"}</strong><small className="text-[10px] font-bold tracking-[.2em]">FLEET MANAGEMENT</small></span>
              </div>
              <div className="bg-slate-50 p-5">
                <p className="text-xs text-slate-500">Espace entreprise</p>
                <h3 className="mt-2 text-xl font-extrabold">{title || "Titre du dashboard"}</h3>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-slate-100 bg-white p-3"><p className="text-xs text-slate-500">Véhicules</p><b className="text-2xl">24</b></div>
                  <div className="rounded-xl border border-slate-100 bg-white p-3"><p className="text-xs text-slate-500">En mouvement</p><b className="text-2xl">18</b></div>
                </div>
                <div className="mt-3 rounded-lg p-3 text-center text-xs font-bold text-white" style={{ backgroundColor: color }}>Action principale</div>
              </div>
            </div>
          </section>
        </form>
      </div>
    </main>
  );
}
