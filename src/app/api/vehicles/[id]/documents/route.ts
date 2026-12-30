import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const BUCKET = "vehicle-documents";
const MAX_BYTES = 10 * 1024 * 1024;
const categories = ["insurance", "registration", "technical_inspection", "permit", "other"] as const;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const metadataSchema = z.object({
  category: z.enum(categories),
  label: z.string().trim().min(2).max(120),
  expiry_date: z.string().date().nullable().optional(),
});

function errorResponse(error: unknown) {
  return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "vehicles", false))) {
      return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
    }
    const { data: vehicle, error: vehicleError } = await supabase.from("vehicles")
      .select("id,registration,make,model,workspace_owner_id")
      .eq("id", id).eq("company_id", companyId).maybeSingle();
    if (vehicleError) throw vehicleError;
    if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });

    const { data, error } = await supabase.from("vehicle_documents")
      .select("id,category,label,file_path,file_name,mime_type,file_size_bytes,expiry_date,reminder_days,created_at")
      .eq("company_id", companyId).eq("vehicle_id", id)
      .order("expiry_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    const documents = await Promise.all((data ?? []).map(async (doc) => {
      const { data: signed, error: signedError } = await supabase.storage.from(BUCKET).createSignedUrl(doc.file_path, 60 * 30);
      return { ...doc, signed_url: signedError ? null : signed?.signedUrl ?? null };
    }));
    return NextResponse.json({ vehicle, documents });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  let uploadedPath: string | null = null;
  try {
    const { id } = await context.params;
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "vehicles", true))) {
      return NextResponse.json({ error: "Vous n'avez pas le droit d'ajouter un document." }, { status: 403 });
    }
    const form = await request.formData();
    const parsed = metadataSchema.safeParse({
      category: form.get("category"),
      label: form.get("label"),
      expiry_date: form.get("expiry_date") || null,
    });
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Informations invalides." }, { status: 400 });
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Veuillez sélectionner un fichier." }, { status: 400 });
    if (!allowedTypes.has(file.type)) return NextResponse.json({ error: "Format accepté : PDF, JPG, PNG ou WEBP." }, { status: 400 });
    if (file.size < 1 || file.size > MAX_BYTES) return NextResponse.json({ error: "Le fichier doit faire moins de 10 Mo." }, { status: 400 });

    const { data: vehicle, error: vehicleError } = await supabase.from("vehicles")
      .select("id,workspace_owner_id").eq("id", id).eq("company_id", companyId).maybeSingle();
    if (vehicleError) throw vehicleError;
    if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    if (!vehicle.workspace_owner_id) return NextResponse.json({ error: "Espace administrateur du véhicule introuvable." }, { status: 409 });

    const extension = file.type === "application/pdf" ? "pdf" : file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const safeName = file.name.replace(/[\\/]/g, "_").replace(/[\\u0000-\\u001f]/g, "_").slice(0, 160) || `document.${extension}`;
    uploadedPath = `${companyId}/${vehicle.workspace_owner_id}/${id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(uploadedPath, file, {
      contentType: file.type, upsert: false, cacheControl: "3600",
    });
    if (uploadError) throw uploadError;

    const { data, error } = await supabase.from("vehicle_documents").insert({
      company_id: companyId,
      workspace_owner_id: vehicle.workspace_owner_id,
      vehicle_id: id,
      category: parsed.data.category,
      label: parsed.data.label,
      file_path: uploadedPath,
      file_name: safeName,
      mime_type: file.type,
      file_size_bytes: file.size,
      expiry_date: parsed.data.expiry_date ?? null,
      uploaded_by: user.id,
    }).select("id,category,label,file_name,mime_type,file_size_bytes,expiry_date,reminder_days,created_at").single();
    if (error) {
      await supabase.storage.from(BUCKET).remove([uploadedPath]);
      uploadedPath = null;
      throw error;
    }
    return NextResponse.json({ document: data }, { status: 201 });
  } catch (error) {
    if (uploadedPath) {
      const { supabase } = await getCurrentCompany();
      await supabase.storage.from(BUCKET).remove([uploadedPath]).catch(() => undefined);
    }
    return errorResponse(error);
  }
}
