import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuration Supabase Admin manquante.");
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

const driverSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  licence_number: z.string().trim().max(80).optional().or(z.literal("")),
});

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Aucune entreprise associée à ce compte." }, { status: 403 });
    const { data, error } = await supabase.from("drivers").select("id,full_name,phone,email,licence_number,photo_path,created_at").eq("company_id", companyId).order("created_at", { ascending: false });
    if (error) throw error;
    const service = (data ?? []).some((driver) => driver.photo_path) ? serviceClient() : null;
    const drivers = await Promise.all((data ?? []).map(async (driver) => {
      if (!driver.photo_path) return { ...driver, photo_url: null };
      const { data: signed } = await service!.storage.from("fleet-photos").createSignedUrl(driver.photo_path, 60 * 60 * 24 * 7);
      return { ...driver, photo_url: signed?.signedUrl ?? null };
    }));
    return NextResponse.json({ drivers });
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
    const parsed = driverSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { data, error } = await supabase.from("drivers").insert({ ...parsed.data, company_id: companyId }).select("id,full_name,phone,email,licence_number,created_at").single();
    if (error) throw error;
    return NextResponse.json({ driver: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
