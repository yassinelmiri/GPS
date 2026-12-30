import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    const { data, error } = await supabase.from("alerts")
      .select("id,vehicle_id,kind,message,read_at,created_at,vehicles(registration)")
      .eq("company_id", companyId).order("created_at", { ascending: false }).limit(300);
    if (error) throw error;
    return NextResponse.json({ alerts: data ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function PATCH() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    const { data, error } = await supabase.from("alerts")
      .update({ read_at: new Date().toISOString() })
      .eq("company_id", companyId)
      .is("read_at", null)
      .select("id");
    if (error) throw error;
    return NextResponse.json({ updated: data?.length ?? 0 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
