import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const vehicleSchema = z.object({
  registration: z.string().trim().min(2).max(32),
  make: z.string().trim().max(80).optional().or(z.literal("")),
  model: z.string().trim().max(80).optional().or(z.literal("")),
  category: z.string().trim().max(60).optional().or(z.literal("")),
  status: z.enum(["moving", "stopped", "offline"]).default("offline"),
});

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Aucune entreprise associée à ce compte." }, { status: 403 });
    const { data, error } = await supabase.from("vehicles").select("id,registration,make,model,category,status,created_at").eq("company_id", companyId).order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ vehicles: data ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Aucune entreprise associée à ce compte." }, { status: 403 });
    if (!["super_admin", "company_admin", "fleet_manager"].includes(role ?? "")) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    const parsed = vehicleSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { data, error } = await supabase.from("vehicles").insert({ ...parsed.data, company_id: companyId }).select("id,registration,make,model,category,status,created_at").single();
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "Cette immatriculation existe déjà dans votre parc." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ vehicle: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
