import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const BUCKET = "vehicle-documents";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string; documentId: string }> }) {
  try {
    const { id, documentId } = await context.params;
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "vehicles", true))) {
      return NextResponse.json({ error: "Permission insuffisante." }, { status: 403 });
    }
    const { data: document, error: findError } = await supabase.from("vehicle_documents")
      .select("id,file_path").eq("id", documentId).eq("vehicle_id", id).eq("company_id", companyId).maybeSingle();
    if (findError) throw findError;
    if (!document) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
    const { error: deleteError } = await supabase.from("vehicle_documents")
      .delete().eq("id", documentId).eq("vehicle_id", id).eq("company_id", companyId);
    if (deleteError) throw deleteError;
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([document.file_path]);
    if (storageError) return NextResponse.json({ success: true, warning: "Document supprimé de la liste, mais le fichier doit être supprimé du stockage." });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
