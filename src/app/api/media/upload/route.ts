import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getCurrentCompany } from "@/lib/supabase/company";

export const runtime = "nodejs";

const BUCKET = "fleet-photos";
const MAX_SIZE = 5 * 1024 * 1024;
const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuration Supabase Admin manquante.");
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    if (!["super_admin", "company_admin", "fleet_manager"].includes(role ?? "")) return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });

    const form = await request.formData();
    const entity = String(form.get("entity") || "");
    const id = String(form.get("id") || "");
    const file = form.get("photo");
    if (!["vehicles", "drivers"].includes(entity) || !/^[0-9a-f-]{36}$/i.test(id) || !(file instanceof File)) {
      return NextResponse.json({ error: "Données de photo invalides." }, { status: 400 });
    }
    if (!MIME_EXT[file.type] || file.size <= 0 || file.size > MAX_SIZE) {
      return NextResponse.json({ error: "Choisissez une image JPG, PNG ou WEBP de 5 Mo maximum." }, { status: 400 });
    }

    const { data: record, error: recordError } = await supabase.from(entity).select("id,photo_path").eq("id", id).eq("company_id", companyId).maybeSingle();
    if (recordError) throw recordError;
    if (!record) return NextResponse.json({ error: "Élément introuvable dans votre entreprise." }, { status: 404 });

    const service = serviceClient();
    const path = `${companyId}/${entity}/${id}/${randomUUID()}.${MIME_EXT[file.type]}`;
    const { error: uploadError } = await service.storage.from(BUCKET).upload(path, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (uploadError) throw uploadError;

    const { error: updateError } = await supabase.from(entity).update({ photo_path: path }).eq("id", id).eq("company_id", companyId);
    if (updateError) {
      await service.storage.from(BUCKET).remove([path]);
      throw updateError;
    }
    if (record.photo_path) await service.storage.from(BUCKET).remove([record.photo_path]);

    const { data: signed, error: signedError } = await service.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 24 * 7);
    if (signedError) throw signedError;
    return NextResponse.json({ photo_url: signed.signedUrl, photo_path: path });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur pendant l'envoi de la photo." }, { status: 500 });
  }
}
