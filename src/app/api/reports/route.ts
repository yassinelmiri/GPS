import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "reports", false))) {
      return NextResponse.json({ error: "Accès au module Rapports non autorisé." }, { status: 403 });
    }

    const [trips, vehicles, alerts, fuel, maintenance] = await Promise.all([
      supabase.from("trips")
        .select("id,vehicle_id,started_at,ended_at,distance_km,vehicles(registration,make,model)")
        .eq("company_id", companyId).order("started_at", { ascending: false }).limit(3000),
      supabase.from("vehicles")
        .select("id,registration,make,model,status")
        .eq("company_id", companyId).order("registration"),
      supabase.from("alerts")
        .select("id,kind,created_at,read_at")
        .eq("company_id", companyId).order("created_at", { ascending: false }).limit(3000),
      supabase.from("fuel_logs")
        .select("id,vehicle_id,logged_at,liters,total_cost,price_per_liter,source,vehicles(registration)")
        .eq("company_id", companyId).order("logged_at", { ascending: false }).limit(3000),
      supabase.from("maintenance_records")
        .select("id,vehicle_id,kind,due_at,cost,completed_at,created_at,vehicles(registration)")
        .eq("company_id", companyId).order("created_at", { ascending: false }).limit(2000),
    ]);

    for (const result of [trips, vehicles, alerts, maintenance]) {
      if (result.error) throw result.error;
    }
    const fuelUnavailable = Boolean(fuel.error && ["42P01", "PGRST205", "PGRST204"].includes(fuel.error.code ?? ""));
    if (fuel.error && !fuelUnavailable) throw fuel.error;

    return NextResponse.json({
      trips: trips.data ?? [],
      vehicles: vehicles.data ?? [],
      alerts: alerts.data ?? [],
      fuel_logs: fuelUnavailable ? [] : fuel.data ?? [],
      maintenance: maintenance.data ?? [],
      fuel_migration_required: fuelUnavailable,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur de chargement des rapports." }, { status: 500 });
  }
}
