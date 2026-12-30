import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getCurrentCompany } from "@/lib/supabase/company";

export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Aucune entreprise associée." }, { status: 403 });
    const today = new Date(); today.setHours(0,0,0,0);
    const { data: membership, error: membershipError } = await supabase.from("company_members").select("manager_id").eq("company_id",companyId).eq("user_id",user.id).maybeSingle();
    if (membershipError) throw membershipError;
    const brandingUserId = role === "super_admin" || role === "company_admin" ? user.id : (membership?.manager_id ?? user.id);
    const serviceUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceUrl || !serviceKey) throw new Error("Configuration Supabase Admin manquante.");
    const service = createSupabaseClient(serviceUrl,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
    const [company, vehicles, drivers, devices, alerts, maintenance, trips, positions] = await Promise.all([
      service.from("user_branding").select("dashboard_title,dashboard_color,logo_url").eq("company_id",companyId).eq("user_id",brandingUserId).maybeSingle(),
      supabase.from("vehicles").select("id,registration,make,model,status,created_at", { count: "exact" }).eq("company_id", companyId).order("created_at", { ascending: false }).limit(8),
      supabase.from("drivers").select("id", { count: "exact", head: true }).eq("company_id", companyId),
      supabase.from("gps_devices").select("id", { count: "exact", head: true }).eq("company_id", companyId),
      supabase.from("alerts").select("id", { count: "exact", head: true }).eq("company_id", companyId).is("read_at", null),
      supabase.from("maintenance_records").select("id", { count: "exact", head: true }).eq("company_id", companyId).is("completed_at", null),
      supabase.from("trips").select("id", { count: "exact", head: true }).eq("company_id", companyId).gte("started_at", today.toISOString()),
      supabase.from("gps_positions").select("id,vehicle_id,latitude,longitude,speed_kmh,recorded_at,vehicles(registration)").eq("company_id", companyId).eq("source", "live").order("recorded_at", { ascending: false }).limit(300),
    ]);
    for (const result of [company, vehicles, drivers, devices, alerts, maintenance, trips, positions]) if (result.error) throw result.error;
    const { data: ownPermissions, error: ownPermissionError } = await supabase.from("module_permissions").select("module_key,can_view").eq("company_id",companyId).eq("user_id",user.id);
    if (ownPermissionError) throw ownPermissionError;
    const allModules = ["dashboard","vehicles","map","gps_devices","trips","drivers","alerts","maintenance","geofences","reports","team","invoices","appearance","fuel","working_hours"];
    const accessModules = role === "super_admin" || (role === "company_admin" && !(ownPermissions ?? []).length) ? allModules : (ownPermissions ?? []).filter(p => p.can_view).map(p => p.module_key);
    const latest = new Map<string, NonNullable<typeof positions.data>[number]>();
    for (const position of positions.data ?? []) if (!latest.has(position.vehicle_id)) latest.set(position.vehicle_id, position);
    const rows = vehicles.data ?? [];
    return NextResponse.json({
      cacheScope: `${companyId}:${user.id}`,
      branding: company.data ?? { dashboard_title: "TRAKSYLA", dashboard_color: "#dc2626", logo_url: null },
      actorRole: role,
      accessModules,
      metrics: { vehicles: vehicles.count ?? rows.length, drivers: drivers.count ?? 0, devices: devices.count ?? 0,
        unreadAlerts: alerts.count ?? 0, pendingMaintenance: maintenance.count ?? 0, tripsToday: trips.count ?? 0,
        moving: rows.filter(v => v.status === "moving").length, stopped: rows.filter(v => v.status === "stopped").length,
        offline: rows.filter(v => v.status === "offline").length },
      recentVehicles: rows, livePositions: Array.from(latest.values()),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
