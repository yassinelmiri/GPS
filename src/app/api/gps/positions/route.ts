import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    const { data, error } = await supabase
      .from("gps_positions")
      .select("id,vehicle_id,latitude,longitude,speed_kmh,heading,recorded_at,vehicles(id,registration,make,model)")
      .eq("company_id", companyId)
      .eq("source", "live")
      .order("recorded_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    const latest = new Map<string, (typeof data)[number]>();
    for (const position of data ?? []) {
      if (!latest.has(position.vehicle_id)) latest.set(position.vehicle_id, position);
    }
    return NextResponse.json({ positions: Array.from(latest.values()) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
