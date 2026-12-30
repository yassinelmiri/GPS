import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const circleSchema = z.object({
  type: z.literal("circle"),
  center: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
  radius_m: z.number().int().min(50).max(100000),
});
const createSchema = z.object({ name: z.string().trim().min(2).max(100), zone_type: z.enum(["authorized", "restricted"]).default("authorized"), vehicle_ids: z.array(z.string().uuid()).max(500).default([]), shape: circleSchema });

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    const [{ data, error }, { data: vehicles, error: vehiclesError }] = await Promise.all([
      supabase.from("geofences").select("id,name,shape,created_at").eq("company_id", companyId).order("created_at", { ascending: false }),
      supabase.from("vehicles").select("id,registration,make,model").eq("company_id", companyId).order("registration", { ascending: true }),
    ]);
    if (error) throw error;
    if (vehiclesError) throw vehiclesError;
    const geofences = (data ?? []).map(item => ({ ...item, vehicle_ids: Array.isArray((item.shape as { vehicle_ids?: unknown } | null)?.vehicle_ids) ? (item.shape as { vehicle_ids: string[] }).vehicle_ids : [] }));
    return NextResponse.json({ geofences, vehicles: vehicles ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!["super_admin", "company_admin", "fleet_manager"].includes(role ?? "")) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    if (parsed.data.vehicle_ids.length) {
      const { data: matchedVehicles, error: vehicleError } = await supabase.from("vehicles").select("id").eq("company_id", companyId).in("id", parsed.data.vehicle_ids);
      if (vehicleError) throw vehicleError;
      if ((matchedVehicles ?? []).length !== parsed.data.vehicle_ids.length) return NextResponse.json({ error: "Un ou plusieurs véhicules ne sont pas accessibles dans votre entreprise." }, { status: 400 });
    }
    const { data, error } = await supabase.from("geofences").insert({ company_id: companyId, name: parsed.data.name, shape: { ...parsed.data.shape, zone_type: parsed.data.zone_type, vehicle_ids: parsed.data.vehicle_ids } }).select("id,name,shape,created_at").single();
    if (error) throw error;
    return NextResponse.json({ geofence: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
