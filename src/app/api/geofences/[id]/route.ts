import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!["super_admin", "company_admin", "fleet_manager"].includes(role ?? "")) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    const { data, error } = await supabase.from("geofences").delete().eq("id", id).eq("company_id", companyId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Zone introuvable." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
