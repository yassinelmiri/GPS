import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getCurrentCompany } from "@/lib/supabase/company";

const vehicleSchema = z.object({
  registration: z.string().trim().min(2).max(32),
  make: z.string().trim().max(80).optional().or(z.literal("")),
  model: z.string().trim().max(80).optional().or(z.literal("")),
  category: z.string().trim().max(60).optional().or(z.literal("")),
  status: z.enum(["moving", "stopped", "offline"]).default("offline"),
  assigned_driver_id: z.string().uuid().nullable().optional(),
});

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuration Supabase Admin manquante.");
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Aucune entreprise associée à ce compte." }, { status: 403 });

    const columns = "id,registration,make,model,category,status,created_at,workspace_owner_id,assigned_driver_id,photo_path,drivers(full_name,phone)";
    const { data, error } = await supabase.from("vehicles").select(columns).eq("company_id", companyId).order("created_at", { ascending: false });
    if (error) throw error;

    let vehicles = (data ?? []).map(v => ({ ...v, workspace_owner_name: null as string | null, workspace_owner_email: null as string | null }));
    if (role === "super_admin" && vehicles.length) {
      const service = serviceClient();
      const ownerIds = [...new Set(vehicles.map(v => v.workspace_owner_id).filter((id): id is string => Boolean(id)))];
      const [{ data: profiles, error: profileError }, membershipsResult] = await Promise.all([
        ownerIds.length ? service.from("profiles").select("id,full_name").in("id", ownerIds) : Promise.resolve({ data: [], error: null }),
        ownerIds.length ? service.from("company_members").select("user_id,role").eq("company_id", companyId).in("user_id", ownerIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (profileError) throw profileError;
      if (membershipsResult.error) throw membershipsResult.error;
      const profileById = new Map((profiles ?? []).map(p => [p.id, p.full_name]));
      const roleById = new Map((membershipsResult.data ?? []).map(m => [m.user_id, m.role]));
      vehicles = vehicles.map(v => ({
        ...v,
        workspace_owner_name: v.workspace_owner_id === user.id ? "PROPRIÉTAIRE" : (profileById.get(v.workspace_owner_id ?? "") || "Administrateur"),
        workspace_owner_email: roleById.get(v.workspace_owner_id ?? "") === "company_admin" ? "Administrateur" : (v.workspace_owner_id === user.id ? "PROPRIÉTAIRE" : "Compte administrateur"),
      }));
    }
    const service = vehicles.some((vehicle) => vehicle.photo_path) ? serviceClient() : null;
    vehicles = await Promise.all(vehicles.map(async (vehicle) => {
      if (!vehicle.photo_path) return { ...vehicle, photo_url: null };
      const { data: signed } = await service!.storage.from("fleet-photos").createSignedUrl(vehicle.photo_path, 60 * 60 * 24 * 7);
      return { ...vehicle, photo_url: signed?.signedUrl ?? null };
    }));
    return NextResponse.json({ vehicles, showWorkspaceOwner: role === "super_admin" });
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
    if (parsed.data.assigned_driver_id) { const { data: driver } = await supabase.from("drivers").select("id").eq("id", parsed.data.assigned_driver_id).eq("company_id", companyId).maybeSingle(); if (!driver) return NextResponse.json({ error: "Conducteur introuvable dans votre entreprise." }, { status: 400 }); }
    const { data, error } = await supabase.from("vehicles").insert({ ...parsed.data, company_id: companyId, assigned_driver_id: parsed.data.assigned_driver_id ?? null }).select("id,registration,make,model,category,status,created_at,workspace_owner_id,assigned_driver_id").single();
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "Cette immatriculation existe déjà dans votre parc." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ vehicle: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
