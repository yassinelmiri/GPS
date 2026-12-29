import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const updateSchema = z.object({
  registration: z.string().trim().min(2).max(32),
  make: z.string().trim().max(80).optional().or(z.literal("")),
  model: z.string().trim().max(80).optional().or(z.literal("")),
  category: z.string().trim().max(60).optional().or(z.literal("")),
  status: z.enum(["moving", "stopped", "offline"]),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!["super_admin", "company_admin", "fleet_manager"].includes(role ?? "")) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { data, error } = await supabase.from("vehicles").update(parsed.data).eq("id", id).eq("company_id", companyId).select("id,registration,make,model,category,status").single();
    if (error) {
      if (error.code === "PGRST116") return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
      if (error.code === "23505") return NextResponse.json({ error: "Cette immatriculation existe déjà." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ vehicle: data });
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
    if (!["super_admin", "company_admin"].includes(role ?? "")) return NextResponse.json({ error: "Seul un administrateur peut supprimer un véhicule." }, { status: 403 });
    const { error } = await supabase.from("vehicles").delete().eq("id", id).eq("company_id", companyId);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
