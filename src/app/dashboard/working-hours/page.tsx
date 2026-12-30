"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, CalendarClock, Clock3, Save, LoaderCircle, ShieldCheck,
  MoonStar, Sun, Check, AlertTriangle
} from "lucide-react";

type Settings = {
  work_days: number[];
  holidays: string[];
  start_time: string;
  end_time: string;
  timezone: string;
  alert_engine_outside_hours: boolean;
  alert_engine_non_working_days: boolean;
};

const weekdays = [
  { value: 1, label: "Lundi", short: "Lun" },
  { value: 2, label: "Mardi", short: "Mar" },
  { value: 3, label: "Mercredi", short: "Mer" },
  { value: 4, label: "Jeudi", short: "Jeu" },
  { value: 5, label: "Vendredi", short: "Ven" },
  { value: 6, label: "Samedi", short: "Sam" },
  { value: 0, label: "Dimanche", short: "Dim" },
];

const initial: Settings = {
  work_days: [1, 2, 3, 4, 5],
  holidays: [],
  start_time: "08:00",
  end_time: "18:00",
  timezone: "Africa/Casablanca",
  alert_engine_outside_hours: true,
  alert_engine_non_working_days: true,
};

export default function WorkingHoursPage() {
  const [settings, setSettings] = useState<Settings>(initial);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [holidayDate, setHolidayDate] = useState("");

  useEffect(() => {
    fetch("/api/dashboard/working-hours", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Chargement impossible.");
        setSettings({ ...initial, ...data.settings, work_days: data.settings.work_days ?? initial.work_days });
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Erreur de chargement."))
      .finally(() => setLoading(false));
  }, []);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setSuccess("");
  }

  function toggleDay(day: number) {
    const selected = settings.work_days.includes(day)
      ? settings.work_days.filter((value) => value !== day)
      : [...settings.work_days, day];
    update("work_days", selected);
  }

  async function save() {
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/dashboard/working-hours", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Enregistrement impossible.");
      setSettings({ ...initial, ...data.settings });
      setSuccess("Les horaires et les alertes ont été enregistrés pour votre espace.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Erreur d'enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900">
          <ArrowLeft size={16}/> Retour au tableau de bord
        </Link>

        <div className="mb-7 mt-5">
          <p className="fleet-accent-text text-xs font-extrabold tracking-[.18em]">PARAMÈTRES DE LA FLOTTE</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900">Horaires de travail</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Définissez les jours et les heures de votre activité. TRAKSYLA surveille automatiquement les démarrages moteur en dehors de ce planning.
          </p>
        </div>

        {error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><AlertTriangle size={18} className="mt-0.5 shrink-0"/>{error}</div>}
        {success && <div role="status" className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700"><Check size={18}/>{success}</div>}

        <div className="grid gap-6 lg:grid-cols-[1.25fr_.75fr]">
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 p-5 md:p-6">
              <span className="rounded-2xl bg-blue-50 p-3 text-blue-600"><CalendarClock size={22}/></span>
              <div><h2 className="font-extrabold text-slate-900">Planning hebdomadaire</h2><p className="mt-1 text-xs text-slate-500">Choisissez les jours ouvrés de votre entreprise.</p></div>
            </div>
            <div className="space-y-6 p-5 md:p-6">
              <div>
                <p className="mb-3 text-sm font-bold text-slate-700">Jours de travail</p>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                  {weekdays.map((day) => {
                    const active = settings.work_days.includes(day.value);
                    return <button key={day.value} type="button" disabled={loading} onClick={() => toggleDay(day.value)}
                      aria-pressed={active} className={"rounded-2xl border px-2 py-3 text-center transition " + (active ? "border-blue-500 bg-blue-50 text-blue-700 shadow-sm" : "border-slate-200 bg-white text-slate-500 hover:border-slate-300")}>
                      <span className="block text-xs font-bold">{day.short}</span>
                      <span className={"mx-auto mt-2 flex h-6 w-6 items-center justify-center rounded-full " + (active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-400")}>{active ? <Check size={14}/> : <span className="text-[10px]">—</span>}</span>
                    </button>;
                  })}
                </div>
                {settings.work_days.length === 0 && <p className="mt-2 text-xs font-medium text-red-600">Sélectionnez au moins un jour de travail.</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700">Début du travail
                  <span className="relative mt-2 block"><Clock3 size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input type="time" value={settings.start_time} disabled={loading} onChange={(event) => update("start_time", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"/></span>
                </label>
                <label className="block text-sm font-bold text-slate-700">Fin du travail
                  <span className="relative mt-2 block"><Clock3 size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input type="time" value={settings.end_time} disabled={loading} onChange={(event) => update("end_time", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"/></span>
                </label>
              </div>

              <label className="block text-sm font-bold text-slate-700">Fuseau horaire
                <select value={settings.timezone} disabled={loading} onChange={(event) => update("timezone", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                  <option value="Africa/Casablanca">Maroc — Africa/Casablanca</option>
                  <option value="Europe/Paris">France — Europe/Paris</option>
                  <option value="Africa/Abidjan">Côte d’Ivoire — Africa/Abidjan</option>
                  <option value="UTC">UTC</option>
                </select>
              </label>


              <div className="border-t border-slate-100 pt-5">
                <div className="mb-3"><p className="text-sm font-bold text-slate-700">Jours fériés et fermetures exceptionnelles</p><p className="mt-1 text-xs text-slate-500">Ajoutez les dates où votre entreprise ne travaille pas, même si elles tombent un jour normalement ouvré.</p></div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input type="date" value={holidayDate} disabled={loading} onChange={(event) => setHolidayDate(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"/>
                  <button type="button" disabled={!holidayDate || settings.holidays.includes(holidayDate)} onClick={() => { update("holidays", [...settings.holidays, holidayDate].sort()); setHolidayDate(""); }} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40">Ajouter une date</button>
                </div>
                {settings.holidays.length > 0 ? <div className="mt-3 flex flex-wrap gap-2">{settings.holidays.map((date) => <span key={date} className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">{new Date(date+"T12:00:00").toLocaleDateString("fr-FR")}<button type="button" onClick={() => update("holidays", settings.holidays.filter((item) => item !== date))} aria-label={"Supprimer le jour férié "+date} className="text-amber-700 hover:text-red-600">×</button></span>)}</div> : <p className="mt-2 text-xs text-slate-400">Aucune date exceptionnelle ajoutée.</p>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
                <div><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Résumé du planning</p><p className="mt-1 font-extrabold text-slate-800">{settings.start_time} – {settings.end_time}</p><p className="mt-1 text-xs text-slate-500">{settings.work_days.length} jour(s) actif(s) · {settings.timezone}</p></div>
                <span className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm">{settings.work_days.length === 5 ? "Semaine classique" : "Planning personnalisé"}</span>
              </div>
            </div>
          </section>

          <div className="space-y-6">
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-slate-100 p-5">
                <span className="rounded-2xl bg-amber-50 p-3 text-amber-600"><ShieldCheck size={22}/></span>
                <div><h2 className="font-extrabold text-slate-900">Alertes moteur</h2><p className="mt-1 text-xs text-slate-500">Détection automatique au démarrage.</p></div>
              </div>
              <div className="space-y-4 p-5">
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-amber-300">
                  <input type="checkbox" checked={settings.alert_engine_outside_hours} disabled={loading} onChange={(event) => update("alert_engine_outside_hours", event.target.checked)} className="mt-1 h-4 w-4 accent-amber-500"/>
                  <span><strong className="block text-sm text-slate-800">Moteur démarré hors horaires</strong><small className="mt-1 block leading-5 text-slate-500">Alerte lorsqu’un véhicule démarre avant l’heure de début ou après l’heure de fin.</small></span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-amber-300">
                  <input type="checkbox" checked={settings.alert_engine_non_working_days} disabled={loading} onChange={(event) => update("alert_engine_non_working_days", event.target.checked)} className="mt-1 h-4 w-4 accent-amber-500"/>
                  <span><strong className="block text-sm text-slate-800">Moteur démarré un jour non travaillé ou férié</strong><small className="mt-1 block leading-5 text-slate-500">Alerte les jours désactivés et aux dates fériées ou de fermeture ajoutées ci-dessus.</small></span>
                </label>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-slate-950 p-5 text-white shadow-sm">
              <div className="flex items-center gap-3"><span className="rounded-xl bg-white/10 p-2.5 text-amber-300"><MoonStar size={20}/></span><div><h3 className="font-extrabold">Protection intelligente</h3><p className="mt-1 text-xs text-slate-400">Surveillance basée sur les données GPS.</p></div></div>
              <ul className="mt-4 space-y-3 text-sm text-slate-300">
                <li className="flex gap-2"><Check size={16} className="shrink-0 text-emerald-400"/> Alerte au passage moteur éteint → allumé.</li>
                <li className="flex gap-2"><Check size={16} className="shrink-0 text-emerald-400"/> Fuseau horaire appliqué automatiquement.</li>
                <li className="flex gap-2"><Check size={16} className="shrink-0 text-emerald-400"/> Paramètres isolés pour chaque Administrateur.</li>
              </ul>
            </section>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link href="/dashboard" className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-center text-sm font-bold text-slate-600 hover:bg-slate-50">Annuler</Link>
          <button type="button" onClick={() => void save()} disabled={loading || saving || settings.work_days.length === 0 || settings.start_time === settings.end_time}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <LoaderCircle size={17} className="animate-spin"/> : <Save size={17}/>}
            {saving ? "Enregistrement…" : "Enregistrer les horaires"}
          </button>
        </div>
      </div>
    </main>
  );
}
