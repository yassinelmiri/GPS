import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const schema = z.object({
  vehicle_id: z.string().uuid(),
  logged_at: z.string().datetime({ offset: true }).optional(),
  liters: z.coerce.number().positive().max(10000),
  price_per_liter: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(100000).optional()),
  total_cost: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(10000000).optional()),
  odometer_km: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(10000000).optional()),
  fuel_level_pct: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(100).optional()),
  station: z.string().trim().max(160).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "fuel", false))) {
      return NextResponse.json({ error: "Accès au module Carburant non autorisé." }, { status: 403 });
    }
    const { data, error } = await supabase.from("fuel_logs")
      .select("id,vehicle_id,logged_at,liters,price_per_liter,total_cost,odometer_km,fuel_level_pct,station,notes,source,vehicles(registration,make,model)")
      .eq("company_id", companyId).order("logged_at", { ascending: false }).limit(500);
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") {
        return NextResponse.json({ fuel_logs: [], migration_required: true });
      }
      throw error;
    }
    return NextResponse.json({ fuel_logs: data ?? [], migration_required: false });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "fuel", true))) {
      return NextResponse.json({ error: "Vous n'avez pas le droit d'ajouter un plein." }, { status: 403 });
    }
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { data: vehicle } = await supabase.from("vehicles").select("id").eq("id", parsed.data.vehicle_id).eq("company_id", companyId).maybeSingle();
    if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    const totalCost = parsed.data.total_cost ?? (parsed.data.price_per_liter != null ? parsed.data.liters * parsed.data.price_per_liter : null);
    const { data, error } = await supabase.from("fuel_logs").insert({
      ...parsed.data, company_id: companyId, created_by: user.id,
      source: "manual", total_cost: totalCost,
      station: parsed.data.station || null, notes: parsed.data.notes || null,
    }).select("id,vehicle_id,logged_at,liters,price_per_liter,total_cost,odometer_km,fuel_level_pct,station,notes,source").single();
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") {
        return NextResponse.json({ error: "La base de données n'est pas encore à jour. Appliquez la migration 0011_telematics_fuel_and_driving.sql dans Supabase SQL Editor." }, { status: 503 });
      }
      throw error;
    }
    if (parsed.data.odometer_km != null) {
      const { error: updateError } = await supabase.from("vehicles").update({ odometer_km: parsed.data.odometer_km }).eq("id", vehicle.id).eq("company_id", companyId);
      if (updateError) throw updateError;
    }
    return NextResponse.json({ fuel_log: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
