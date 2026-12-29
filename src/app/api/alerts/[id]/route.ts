import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";

export async function PATCH(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    const { data, error } = await supabase.from("alerts").update({ read_at: new Date().toISOString() })
      .eq("id", id).eq("company_id", companyId).select("id,read_at").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Alerte introuvable." }, { status: 404 });
    return NextResponse.json({ alert: data });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
