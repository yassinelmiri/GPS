"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { clearFleetLocalCache } from "@/lib/client-cache";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, MapPinned, ShieldCheck, Truck } from "lucide-react";

export default function LoginPage() {
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [showPassword,setShowPassword] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const router = useRouter();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      clearFleetLocalCache();
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible. Vérifiez vos identifiants.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#090d16] text-white lg:grid lg:grid-cols-[1.08fr_.92fr]">
      <div className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25 lg:hidden" style={{backgroundImage:"url(https://d1.awsstatic.com/onedam/marketing-channels/website/aws/en_US/solution-case-studies/approved/images/in-case-study_novus-hi-tech_overview.6b7a591215be2dc6f0bdbc08ba0cba808dacfd91.png)"}} />
      <section className="relative hidden min-h-screen overflow-hidden lg:block">
        <div className="absolute inset-0 bg-cover bg-center" style={{backgroundImage:"url(https://d1.awsstatic.com/onedam/marketing-channels/website/aws/en_US/solution-case-studies/approved/images/in-case-study_novus-hi-tech_overview.6b7a591215be2dc6f0bdbc08ba0cba808dacfd91.png)"}} />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080d18]/95 via-[#080d18]/65 to-[#080d18]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080d18] via-transparent to-[#080d18]/20" />
        <div className="relative z-10 flex min-h-screen flex-col justify-between p-12 xl:p-16">
          <Link href="/" className="flex items-center gap-3 text-xl font-black tracking-tight"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-red-600 shadow-lg shadow-red-950/40"><MapPinned size={24}/></span>TRAKSYLA</Link>
          <div className="max-w-xl pb-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[.2em] text-red-200"><span className="h-2 w-2 rounded-full bg-emerald-400"/> Fleet intelligence platform</span>
            <h1 className="mt-7 text-5xl font-black leading-[1.08] xl:text-6xl">Votre flotte, <span className="text-red-400">sous contrôle.</span></h1>
            <p className="mt-6 max-w-lg text-lg leading-8 text-slate-200">Suivi GPS en temps réel, gestion des véhicules et pilotage de vos opérations depuis un seul espace sécurisé.</p>
            <div className="mt-9 flex flex-wrap gap-5 text-sm font-semibold text-slate-200"><span className="flex items-center gap-2"><Truck size={17} className="text-red-300"/> Suivi de flotte</span><span className="flex items-center gap-2"><ShieldCheck size={17} className="text-red-300"/> Accès sécurisé</span></div>
          </div>
          <p className="text-xs tracking-wide text-slate-400">© {new Date().getFullYear()} TRAKSYLA · Fleet Management</p>
        </div>
      </section>
      <section className="relative z-10 flex min-h-screen items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-12 inline-flex items-center gap-2 text-sm font-semibold text-slate-400 transition hover:text-white"><ArrowLeft size={16}/> Retour au site</Link>
          <div className="mb-9 lg:hidden"><div className="flex items-center gap-3 text-xl font-black"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-red-600"><MapPinned size={22}/></span>TRAKSYLA</div></div>
          <div className="mb-8"><p className="text-xs font-bold uppercase tracking-[.24em] text-red-400">Espace sécurisé</p><h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Bon retour parmi nous</h2><p className="mt-3 text-sm leading-6 text-slate-400">Connectez-vous pour accéder à votre espace de gestion de flotte.</p></div>
          <form onSubmit={submit} className="space-y-5">
            <label className="block text-sm font-semibold text-slate-200">Adresse e-mail
              <span className="relative mt-2 block"><Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"/><input required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" placeholder="nom@entreprise.com" className="h-14 w-full rounded-xl border border-white/10 bg-white/[.05] pl-12 pr-4 text-white outline-none transition placeholder:text-slate-600 focus:border-red-500 focus:ring-4 focus:ring-red-500/10"/></span>
            </label>
            <label className="block text-sm font-semibold text-slate-200">Mot de passe
              <span className="relative mt-2 block"><LockKeyhole size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"/><input required type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" placeholder="Votre mot de passe" className="h-14 w-full rounded-xl border border-white/10 bg-white/[.05] pl-12 pr-12 text-white outline-none transition placeholder:text-slate-600 focus:border-red-500 focus:ring-4 focus:ring-red-500/10"/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?"Masquer le mot de passe":"Afficher le mot de passe"} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white">{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></span>
            </label>
            {error&&<p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
            <button disabled={busy} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-red-600 font-bold text-white shadow-lg shadow-red-950/30 transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60">{busy?"Connexion en cours…":"Se connecter"}<ArrowLeft className="rotate-180" size={17}/></button>
          </form>
          <div className="mt-8 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.03] p-4"><ShieldCheck className="mt-0.5 shrink-0 text-emerald-400" size={18}/><p className="text-xs leading-5 text-slate-400">Votre connexion est protégée. Les accès et fonctionnalités disponibles dépendent des autorisations définies par votre administrateur.</p></div>
        </div>
      </section>
    </main>
  );
}
