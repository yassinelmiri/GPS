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
const editSchema = schema.partial();
const canManage = (role: string | null | undefined) => ["super_admin", "company_admin", "fleet_manager"].includes(role ?? "");

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!canManage(role)) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });

    if (typeof body.completed === "boolean") {
      const { data, error } = await supabase.from("maintenance_records")
        .update({ completed_at: body.completed ? new Date().toISOString() : null })
        .eq("id", id).eq("company_id", companyId).select("id,completed_at").maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "Intervention introuvable." }, { status: 404 });
      return NextResponse.json({ record: data });
    }

    const parsed = editSchema.safeParse(body);
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      return NextResponse.json({ error: parsed.success ? "Aucune modification fournie." : parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    }
    if (parsed.data.vehicle_id) {
      const { data: vehicle } = await supabase.from("vehicles").select("id").eq("id", parsed.data.vehicle_id).eq("company_id", companyId).maybeSingle();
      if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    }
    const update = { ...parsed.data, ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes || null } : {}) };
    const { data, error } = await supabase.from("maintenance_records").update(update)
      .eq("id", id).eq("company_id", companyId)
      .select("id,vehicle_id,kind,due_at,cost,notes,completed_at").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Intervention introuvable." }, { status: 404 });
    return NextResponse.json({ record: data });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!canManage(role)) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    const { data, error } = await supabase.from("maintenance_records").delete()
      .eq("id", id).eq("company_id", companyId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Intervention introuvable." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
