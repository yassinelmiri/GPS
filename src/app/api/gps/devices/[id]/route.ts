import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const schema = z.object({ vehicle_id: z.string().uuid().nullable() });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!["super_admin", "company_admin"].includes(role ?? "")) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Affectation invalide." }, { status: 400 });
    if (parsed.data.vehicle_id) {
      const { data: vehicle, error } = await supabase.from("vehicles").select("id").eq("id", parsed.data.vehicle_id).eq("company_id", companyId).maybeSingle();
      if (error) throw error;
      if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable dans cette entreprise." }, { status: 404 });
    }
    const { error } = await supabase.from("vehicles").update({ gps_device_id: parsed.data.vehicle_id ? id : null }).eq("gps_device_id", id).eq("company_id", companyId);
    if (error) throw error;
    if (parsed.data.vehicle_id) {
      const { error: assignError } = await supabase.from("vehicles").update({ gps_device_id: id }).eq("id", parsed.data.vehicle_id).eq("company_id", companyId);
      if (assignError) throw assignError;
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
