"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { clearFleetLocalCache, installFleetApiCache } from "@/lib/client-cache";
import {
  Activity, Bell, CarFront, FileSpreadsheet, Gauge, MapPinned, Menu, LogOut, Fuel, Clock3, BrainCircuit, FileText,
  RadioTower, Route, Settings2, ShieldCheck, Users, Wrench, X, ChevronDown, ChevronRight
} from "lucide-react";

type Branding = { dashboard_title?: string | null; dashboard_color?: string | null; logo_url?: string | null };
type Summary = { branding?: Branding; accessModules?: string[]; actorRole?: string };

const DEFAULT_COLOR = "#dc2626";
const items = [
  { label: "Vue d'ensemble", href: "/dashboard", key: "dashboard", icon: Gauge },
  { label: "Assistant IA", href: "/dashboard/ai-assistant", key: "dashboard", icon: BrainCircuit },
  { label: "Véhicules", href: "/dashboard/vehicles", key: "vehicles", icon: CarFront },
  { label: "Documents véhicules", href: "/dashboard/vehicle-documents", key: "vehicles", icon: FileText },
  { label: "Carte GPS", href: "/dashboard/map", key: "map", icon: MapPinned },
  { label: "Appareils GPS", href: "/dashboard/gps-devices", key: "gps_devices", icon: RadioTower },
  { label: "Trajets", href: "/dashboard/trips", key: "trips", icon: Route },
  { label: "Conducteurs", href: "/dashboard/drivers", key: "drivers", icon: Users },
  { label: "Carburant", href: "/dashboard/fuel", key: "fuel", icon: Fuel },
  { label: "Alertes", href: "/dashboard/alerts", key: "alerts", icon: Bell },
  { label: "Maintenance", href: "/dashboard/maintenance", key: "maintenance", icon: Wrench },
  { label: "Zones GPS", href: "/dashboard/geofences", key: "geofences", icon: MapPinned },
  { label: "Rapports", href: "/dashboard/reports", key: "reports", icon: FileSpreadsheet },
  { label: "Équipe & accès", href: "/dashboard/team", key: "team", icon: ShieldCheck },
  { label: "Factures", href: "/dashboard/invoices", key: "invoices", icon: FileSpreadsheet },
  { label: "Horaires de travail", href: "/dashboard/working-hours", key: "working_hours", icon: Clock3 },
  { label: "Personnalisation", href: "/dashboard/appearance", key: "appearance", icon: Settings2 },
];

const navigationGroups = [
  { id: "principal", label: "PRINCIPAL", items: ["/dashboard"] },
  { id: "flotte", label: "FLOTTE", items: ["/dashboard/vehicles", "/dashboard/gps-devices", "/dashboard/drivers", "/dashboard/geofences"] },
  { id: "surveillance", label: "SURVEILLANCE", items: ["/dashboard/alerts", "/dashboard/working-hours"] },
  { id: "gestion", label: "GESTION", items: ["/dashboard/fuel", "/dashboard/maintenance", "/dashboard/vehicle-documents"] },
  { id: "analyse", label: "ANALYSE", items: ["/dashboard/reports", "/dashboard/ai-assistant", "/dashboard/map", "/dashboard/trips"] },
  { id: "administration", label: "ADMINISTRATION", items: ["/dashboard/team", "/dashboard/invoices", "/dashboard/appearance"] },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ principal: true });
  const [groupsLoaded, setGroupsLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const uninstallCache = installFleetApiCache();
    const supabase = createClient();
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") clearFleetLocalCache();
    });
    const load = () => fetch("/api/dashboard/summary", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Chargement impossible");
        if (active) setSummary(d);
      })
      .catch(() => { if (active) setSummary(null); });
    load();
    const onBrandingUpdate = (event: Event) => {
      const detail = (event as CustomEvent<Branding>).detail;
      if (detail && active) setSummary((current) => ({ ...current, branding: detail }));
      load();
    };
    window.addEventListener("fleet-branding-updated", onBrandingUpdate);
    return () => { active = false; authListener.subscription.unsubscribe(); uninstallCache(); window.removeEventListener("fleet-branding-updated", onBrandingUpdate); };
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("traksyla:sidebar-groups");
      if (saved) setOpenGroups({ ...JSON.parse(saved), principal: true });
    } catch { /* Ignore invalid or unavailable local preferences. */ }
    setGroupsLoaded(true);
  }, []);

  useEffect(() => {
    if (!groupsLoaded) return;
    try { localStorage.setItem("traksyla:sidebar-groups", JSON.stringify(openGroups)); } catch { /* Ignore storage limits. */ }
  }, [openGroups, groupsLoaded]);

  const activeGroupId = navigationGroups.find((group) =>
    group.items.some((href) => {
      const item = items.find((entry) => entry.href === href);
      return item && (item.href === "/dashboard" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/"));
    })
  )?.id;

  useEffect(() => {
    if (activeGroupId) setOpenGroups((current) => current[activeGroupId] ? current : { ...current, [activeGroupId]: true });
  }, [activeGroupId]);

  const visibleItems = useMemo(() => {
    const allowed = summary?.accessModules;
    return items.filter((item) => {
      if ((item.key === "appearance" || item.key === "working_hours") && summary?.actorRole !== "super_admin" && summary?.actorRole !== "company_admin") return false;
      if (item.key === "working_hours" && (summary?.actorRole === "super_admin" || summary?.actorRole === "company_admin")) return true;
      return item.key === "dashboard" || !allowed || allowed.includes(item.key);
    });
  }, [summary]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      clearFleetLocalCache();
      router.replace("/login");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

  const title = items.find((item) => item.href === pathname)?.label
    ?? items.find((item) => pathname.startsWith(item.href + "/"))?.label
    ?? "Espace entreprise";
  const dashboardTitle = summary?.branding?.dashboard_title?.trim() || "TRAKSYLA";
  const brandColor = /^#[0-9a-fA-F]{6}$/.test(summary?.branding?.dashboard_color || "")
    ? summary!.branding!.dashboard_color! : DEFAULT_COLOR;
  const shellStyle = { "--brand-color": brandColor, "--brand-color-hover": brandColor } as React.CSSProperties;

  useEffect(() => {
    document.title = `${title} — ${dashboardTitle}`;
    if (summary?.branding?.logo_url) {
      let icon = document.querySelector<HTMLLinkElement>("link[rel=icon]");
      if (!icon) { icon = document.createElement("link"); icon.rel = "icon"; document.head.appendChild(icon); }
      icon.href = summary.branding.logo_url;
    }
  }, [title, dashboardTitle, summary?.branding?.logo_url]);

  const sidebar = (
    <aside className="fleet-sidebar flex h-full w-[276px] shrink-0 flex-col">
      <Link href="/dashboard" className="flex items-center gap-3 px-6 py-7">
        {summary?.branding?.logo_url ? <img src={summary.branding.logo_url} alt="Logo" className="h-11 w-11 rounded-2xl bg-white object-contain p-1 shadow-lg"/> : <span className="fleet-brand-mark flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-lg"><MapPinned size={22}/></span>}
        <span className="min-w-0"><strong className="block truncate text-lg font-black tracking-tight text-white">{dashboardTitle}</strong><small className="text-[10px] font-bold tracking-[.22em] text-red-300">FLEET MANAGEMENT</small></span>
      </Link>
      <nav className="flex-1 space-y-2 overflow-y-auto px-3 pb-5">
        {navigationGroups.map((group) => {
          const groupItems = visibleItems.filter((item) => group.items.includes(item.href));
          if (!groupItems.length) return null;
          const expanded = !!openGroups[group.id] || activeGroupId === group.id;
          return (
            <section key={group.id} className="space-y-1">
              <button type="button" onClick={() => setOpenGroups((current) => ({ ...current, [group.id]: !current[group.id] }))}
                aria-expanded={expanded}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[10px] font-extrabold tracking-[.19em] text-slate-500 transition hover:bg-white/[.04] hover:text-slate-300">
                <span>{group.label}</span>
                {expanded ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
              </button>
              {expanded && <div className="space-y-1">
                {groupItems.map(({ label, href, icon: Icon }) => {
                  const active = href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
                  return <Link key={href} href={href} aria-current={active ? "page" : undefined}
                    className={"fleet-nav-link flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition " + (active ? "is-active" : "")}>
                    <span className="fleet-nav-icon"><Icon size={18} strokeWidth={1.9}/></span><span>{label}</span>{active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-red-400"/>}
                  </Link>;
                })}
              </div>}
            </section>
          );
        })}
      </nav>
      <div className="m-4 rounded-2xl border border-white/10 bg-white/[.04] p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-300"><Activity size={15} className="fleet-accent-text"/> SYSTÈME ACTIF</div>
        <p className="mt-2 text-[11px] leading-5 text-slate-500">Votre espace de gestion de flotte et de suivi GPS.</p>
      </div>
    </aside>
  );

  return (
    <div className="fleet-shell min-h-screen" style={shellStyle}>
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block">{sidebar}</div>
      {mobileOpen && <button aria-label="Fermer le menu" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-black/70 lg:hidden"/>}
      <div className={"fleet-mobile-drawer fixed inset-y-0 left-0 z-50 transition-transform duration-200 lg:hidden " + (mobileOpen ? "translate-x-0" : "-translate-x-full")}>{sidebar}<button onClick={() => setMobileOpen(false)} aria-label="Fermer le menu" className="absolute right-3 top-4 rounded-lg p-2 text-white"><X size={20}/></button></div>
      <div className="min-h-screen lg:pl-[276px]">
        <header className="fleet-topbar sticky top-0 z-30 flex h-[76px] items-center justify-between border-b px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setMobileOpen(true)} aria-label="Ouvrir le menu" className="rounded-xl border p-2.5 text-slate-200 lg:hidden"><Menu size={19}/></button>
            <div className="min-w-0"><p className="fleet-accent-text text-[10px] font-bold uppercase tracking-[.18em]">{dashboardTitle} / FLEET</p><h1 className="truncate text-lg font-extrabold text-white sm:text-xl">{pathname === "/dashboard" ? dashboardTitle : title}</h1></div>
          </div>
          <div className="flex items-center gap-2"><Link href="/dashboard/working-hours" className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-300 hover:border-red-500/40 hover:text-white"><Settings2 size={15}/><span className="hidden sm:inline">Paramètres</span></Link><button type="button" onClick={handleSignOut} disabled={signingOut} className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 disabled:opacity-50"><LogOut size={15}/><span className="hidden sm:inline">{signingOut ? "Déconnexion…" : "Déconnexion"}</span></button></div>
        </header>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
