import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const schema = z.object({
  vehicle_id: z.string().uuid(),
  started_at: z.string().datetime({ offset: true }),
  ended_at: z.string().datetime({ offset: true }).nullable().optional(),
  distance_km: z.coerce.number().min(0).max(1000000).nullable().optional(),
}).superRefine((value, context) => {
  if (value.ended_at && new Date(value.ended_at).getTime() < new Date(value.started_at).getTime()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["ended_at"], message: "La fin du trajet doit être postérieure au départ." });
  }
});

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Aucune entreprise associée." }, { status: 403 });
    const { data, error } = await supabase.from("trips")
      .select("id,vehicle_id,started_at,ended_at,distance_km,source,start_latitude,start_longitude,end_latitude,end_longitude,last_movement_at,vehicles(registration,make,model)")
      .eq("company_id", companyId).order("started_at", { ascending: false }).limit(200);
    if (error) throw error;
    return NextResponse.json({ trips: data ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!["super_admin", "company_admin", "fleet_manager", "dispatcher"].includes(role ?? "")) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { data: vehicle } = await supabase.from("vehicles").select("id").eq("id", parsed.data.vehicle_id).eq("company_id", companyId).maybeSingle();
    if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    const { data: activeTrip } = await supabase.from("trips").select("id")
      .eq("company_id", companyId).eq("vehicle_id", parsed.data.vehicle_id)
      .eq("source", "manual").is("ended_at", null).maybeSingle();
    if (!parsed.data.ended_at && activeTrip) {
      return NextResponse.json({ error: "Ce véhicule possède déjà un trajet manuel en cours." }, { status: 409 });
    }
    const { data, error } = await supabase.from("trips").insert({
      ...parsed.data, company_id: companyId,
      ended_at: parsed.data.ended_at ?? null,
      distance_km: parsed.data.distance_km ?? null,
      source: "manual",
    }).select("id,vehicle_id,started_at,ended_at,distance_km,source").single();
    if (error) throw error;
    return NextResponse.json({ trip: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
