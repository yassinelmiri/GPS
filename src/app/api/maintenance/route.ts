import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const schema = z.object({
  vehicle_id: z.string().uuid(),
  kind: z.string().trim().min(2).max(100),
  due_at: z.string().date().nullable().optional(),
  cost: z.coerce.number().min(0).max(100000000).nullable().optional(),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    const { data, error } = await supabase.from("maintenance_records")
      .select("id,vehicle_id,kind,due_at,cost,notes,completed_at,created_at,vehicles(registration,make,model)")
      .eq("company_id", companyId).order("due_at", { ascending: true }).limit(300);
    if (error) throw error;
    return NextResponse.json({ records: data ?? [] });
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
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { data: vehicle } = await supabase.from("vehicles").select("id").eq("id", parsed.data.vehicle_id).eq("company_id", companyId).maybeSingle();
    if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    const { data, error } = await supabase.from("maintenance_records").insert({
      ...parsed.data, company_id: companyId, due_at: parsed.data.due_at ?? null,
      cost: parsed.data.cost ?? null, notes: parsed.data.notes || null,
    }).select("id,vehicle_id,kind,due_at,cost,notes,completed_at").single();
    if (error) throw error;
    return NextResponse.json({ record: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
