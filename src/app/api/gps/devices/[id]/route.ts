import { randomBytes, createHash } from "node:crypto";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";

const schema = z.object({
  vehicle_id: z.string().uuid().nullable().optional(),
  provider: z.string().trim().min(2).max(80).optional(),
  protocol: z.string().trim().max(80).nullable().optional(),
}).refine(value => Object.keys(value).length > 0, "Aucune modification fournie.");

async function getAuthorizedDevice(id: string) {
  const context = await getCurrentCompany();
  const { supabase, user, companyId, role } = context;
  if (!user) return { response: NextResponse.json({ error: "Authentification requise." }, { status: 401 }) };
  if (!companyId) return { response: NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 }) };
  if (![ "super_admin", "company_admin" ].includes(role ?? "")) return { response: NextResponse.json({ error: "Permission insuffisante." }, { status: 403 }) };
  const { data: device, error } = await supabase.from("gps_devices").select("id,company_id").eq("id", id).eq("company_id", companyId).maybeSingle();
  if (error) throw error;
  if (!device) return { response: NextResponse.json({ error: "Appareil GPS introuvable." }, { status: 404 }) };
  return { supabase, user, companyId, device };
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const auth = await getAuthorizedDevice(id);
    if ("response" in auth) return auth.response;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { supabase, companyId } = auth;
    const { vehicle_id, provider, protocol } = parsed.data;
    if (provider !== undefined || protocol !== undefined) {
      const update: Record<string, string | null> = {};
      if (provider !== undefined) update.provider = provider;
      if (protocol !== undefined) update.protocol = protocol || null;
      const { error } = await supabase.from("gps_devices").update(update).eq("id", id).eq("company_id", companyId);
      if (error) throw error;
    }
    if (vehicle_id !== undefined) {
      if (vehicle_id) {
        const { data: vehicle, error } = await supabase.from("vehicles").select("id").eq("id", vehicle_id).eq("company_id", companyId).maybeSingle();
        if (error) throw error;
        if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable dans cette entreprise." }, { status: 404 });
      }
      const { error: detachError } = await supabase.from("vehicles").update({ gps_device_id: null }).eq("gps_device_id", id).eq("company_id", companyId);
      if (detachError) throw detachError;
      if (vehicle_id) {
        const { error: assignError } = await supabase.from("vehicles").update({ gps_device_id: id }).eq("id", vehicle_id).eq("company_id", companyId);
        if (assignError) throw assignError;
      }
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const auth = await getAuthorizedDevice(id);
    if ("response" in auth) return auth.response;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) return NextResponse.json({ error: "GPS provisioning non configuré sur le serveur." }, { status: 503 });
    const rawToken = randomBytes(32).toString("hex");
    const ingestion_token_hash = createHash("sha256").update(rawToken).digest("hex");
    const admin = createAdminClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error } = await admin.from("gps_devices").update({ ingestion_token_hash }).eq("id", id).eq("company_id", auth.companyId);
    if (error) throw error;
    return NextResponse.json({ success: true, ingestion_token: rawToken, warning: "Copiez ce token maintenant : il ne sera plus affiché." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const auth = await getAuthorizedDevice(id);
    if ("response" in auth) return auth.response;
    const { error } = await auth.supabase.from("gps_devices").delete().eq("id", id).eq("company_id", auth.companyId);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
