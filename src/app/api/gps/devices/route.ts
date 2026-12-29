import { randomBytes, createHash } from "node:crypto";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const schema = z.object({
  imei: z.string().trim().regex(/^\d{8,32}$/, "L'IMEI doit contenir entre 8 et 32 chiffres."),
  provider: z.string().trim().min(2).max(80),
  protocol: z.string().trim().max(80).optional().or(z.literal("")),
});

export async function GET() {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    const { data, error } = await supabase.from("gps_devices").select("id,imei,provider,protocol,last_seen_at").eq("company_id", companyId).order("created_at", { ascending: false });
    if (error) throw error;
    const { data: assignedVehicles, error: vehicleError } = await supabase.from("vehicles").select("id,registration,gps_device_id").eq("company_id", companyId).not("gps_device_id", "is", null);
    if (vehicleError) throw vehicleError;
    const devices = (data ?? []).map((device) => ({ ...device, vehicle: (assignedVehicles ?? []).find((vehicle) => vehicle.gps_device_id === device.id) ?? null }));
    return NextResponse.json({ devices });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!["super_admin", "company_admin"].includes(role ?? "")) return NextResponse.json({ error: "Seul un administrateur peut enregistrer un appareil GPS." }, { status: 403 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const rawToken = randomBytes(32).toString("hex");
    const ingestion_token_hash = createHash("sha256").update(rawToken).digest("hex");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) return NextResponse.json({ error: "GPS provisioning is not configured on the server." }, { status: 503 });
    const admin = createAdminClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await admin.from("gps_devices").insert({
      company_id: companyId, workspace_owner_id: user.id, imei: parsed.data.imei, provider: parsed.data.provider,
      protocol: parsed.data.protocol || null, ingestion_token_hash,
    }).select("id,imei,provider,protocol").single();
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "Cet IMEI est déjà enregistré." }, { status: 409 });
      if (error.code === "42703") return NextResponse.json({ error: "Appliquez d'abord la migration 0003_gps_device_security.sql." }, { status: 503 });
      throw error;
    }
    return NextResponse.json({ device: data, ingestion_token: rawToken, warning: "Copiez ce token maintenant : il ne sera plus affiché." }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
