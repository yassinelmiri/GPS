import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const MODULES = ["dashboard","vehicles","map","gps_devices","trips","drivers","alerts","maintenance","geofences","reports","team","invoices","appearance","fuel"] as const;
const permissionSchema = z.object({ module_key: z.enum(MODULES), can_view: z.boolean(), can_manage: z.boolean() });
const createSchema = z.object({
  email: z.string().trim().email().max(254),
  full_name: z.string().trim().min(2).max(100),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(72),
  role: z.enum(["company_admin","fleet_manager","dispatcher","driver"]),
  permissions: z.array(permissionSchema).max(MODULES.length).default([]),
});

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("La configuration Supabase Admin est manquante.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !["super_admin","company_admin"].includes(role ?? "")) return NextResponse.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });
    if (role === "company_admin") {
      const bootstrapService = adminClient();
      const { error: teamPermissionError } = await bootstrapService.from("module_permissions").upsert(
        [
          { company_id: companyId, user_id: user.id, module_key: "team", can_view: true, can_manage: true, granted_by: user.id, updated_at: new Date().toISOString() },
          { company_id: companyId, user_id: user.id, module_key: "appearance", can_view: true, can_manage: true, granted_by: user.id, updated_at: new Date().toISOString() },
        ],
        { onConflict: "company_id,user_id,module_key" },
      );
      if (teamPermissionError) throw teamPermissionError;
    }
    if (!(await hasModuleAccess(supabase,user.id,companyId,role,"team",false))) return NextResponse.json({ error: "Module Equipe non autorise." }, { status: 403 });
    const [{ data: memberRows, error: memberError }, { data: permissions, error: permissionError }] = await Promise.all([
      supabase.from("company_members").select("user_id,role,manager_id,created_at").eq("company_id", companyId).order("created_at", { ascending: true }),
      supabase.from("module_permissions").select("user_id,module_key,can_view,can_manage").eq("company_id", companyId),
    ]);
    if (memberError) throw memberError;
    if (permissionError) throw permissionError;
    const visibleMembers = role === "company_admin"
      ? (memberRows ?? []).filter(m => m.user_id === user.id || (m.role !== "company_admin" && m.manager_id === user.id))
      : (memberRows ?? []).filter(m => m.user_id === user.id || m.role === "company_admin");
    const memberIds = visibleMembers.map(m => m.user_id);
    const visiblePermissions = (permissions ?? []).filter(p => memberIds.includes(p.user_id));
    const { data: profiles, error: profileError } = memberIds.length
      ? await supabase.from("profiles").select("id,full_name,phone").in("id", memberIds)
      : { data: [], error: null };
    if (profileError) throw profileError;
    const profileById = new Map((profiles ?? []).map(p => [p.id,p]));
    const service = adminClient();
    const authUsers = await Promise.all(memberIds.map(async id => {
      const { data } = await service.auth.admin.getUserById(id);
      return [id, data.user?.email ?? ""] as const;
    }));
    const emailById = new Map(authUsers);
    const members = visibleMembers.map(m => ({ ...m, email: emailById.get(m.user_id) ?? "", profiles: profileById.get(m.user_id) ?? null }));
    const ownRows = visiblePermissions.filter(p => p.user_id === user.id);
    const own = ownRows.length ? ownRows.filter(p => p.can_manage).map(p => p.module_key) : MODULES.filter(key => key !== "appearance");
    // Administrators can configure their workspace, but cannot delegate this control to agents.
    const manageableModules = role === "super_admin" ? MODULES : own.filter(key => key !== "appearance" && key !== "team");
    const canManageTeam = await hasModuleAccess(supabase,user.id,companyId,role,"team",true);
    return NextResponse.json({ members: members ?? [], permissions: visiblePermissions, modules: MODULES, actorRole: role, actorUserId: user.id, manageableModules, canManageTeam });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role: actorRole } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !["super_admin","company_admin"].includes(actorRole ?? "")) return NextResponse.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });
    if (!(await hasModuleAccess(supabase,user.id,companyId,actorRole,"team",true))) return NextResponse.json({ error: "Gestion de equipe non autorisee." }, { status: 403 });
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const input = parsed.data;
    if (actorRole === "super_admin" && input.role !== "company_admin") return NextResponse.json({ error: "Le propriétaire crée uniquement des administrateurs. Chaque administrateur crée ses propres agents." }, { status: 403 });
    if (actorRole === "company_admin" && input.role === "company_admin") return NextResponse.json({ error: "Un administrateur ne peut pas créer un autre administrateur." }, { status: 403 });
    const actorAccess = adminClient();
    const { data: actorPermissions } = await actorAccess.from("module_permissions").select("module_key,can_manage").eq("company_id",companyId).eq("user_id",user.id);
    if (actorRole === "company_admin" && actorPermissions?.length && !actorPermissions.some(p => p.module_key === "team" && p.can_manage)) return NextResponse.json({ error: "Gestion de equipe non autorisee." }, { status: 403 });
    const defaultModules = actorRole === "company_admin" ? MODULES.filter(module_key => module_key !== "appearance" && module_key !== "team") : MODULES;
    const requestedBase = input.permissions.length ? input.permissions : defaultModules.map(module_key => ({ module_key, can_view: true, can_manage: false }));
    // Every newly created administrator must be able to manage their own agents.
    const requested = actorRole === "super_admin"
      ? [...requestedBase.filter(p => p.module_key !== "team" && p.module_key !== "appearance"), { module_key: "team" as const, can_view: true, can_manage: true }, { module_key: "appearance" as const, can_view: true, can_manage: true }]
      : requestedBase;
    const allowedModules = new Set((actorPermissions?.length ? actorPermissions.filter(p => p.can_manage).map(p => p.module_key) : MODULES.filter(key => key !== "appearance")).filter(key => key !== "appearance" && key !== "team"));
    if (actorRole === "company_admin" && requested.some(p => p.module_key === "appearance" || !allowedModules.has(p.module_key))) return NextResponse.json({ error: "Vous pouvez déléguer uniquement vos modules autorisés, sans le contrôle de personnalisation du dashboard." }, { status: 403 });
    const service = adminClient();
    const { data: created, error: createError } = await service.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.full_name, created_by: user.id, account_role: input.role },
    });
    if (createError) throw createError;
    const createdUser = created.user;
    if (!createdUser) throw new Error("La création du compte n'a pas retourné d'utilisateur.");
    const { error: profileError } = await service.from("profiles").upsert({ id: createdUser.id, full_name: input.full_name });
    if (profileError) throw profileError;
    const { error: membershipError } = await service.from("company_members").upsert(
      { company_id: companyId, user_id: createdUser.id, role: input.role, manager_id: user.id },
      { onConflict: "company_id,user_id" },
    );
    if (membershipError) throw membershipError;
    const rows = requested.map(p => ({ company_id: companyId, user_id: createdUser.id, module_key: p.module_key, can_view: p.can_view, can_manage: p.can_manage && (actorRole === "super_admin" || p.can_view), granted_by: user.id }));
    const { error: permissionError } = await service.from("module_permissions").upsert(rows, { onConflict: "company_id,user_id,module_key" });
    if (permissionError) throw permissionError;
    return NextResponse.json({ success: true, user_id: createdUser.id, message: "Compte créé avec succès. L’utilisateur peut se connecter immédiatement." }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de créer le membre." }, { status: 500 });
  }
}

const updateSchema = z.object({
  user_id: z.string().uuid(),
  permissions: z.array(permissionSchema).min(1).max(MODULES.length).optional(),
  full_name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(254).optional(),
  password: z.string().min(8).max(72).optional(),
}).refine(data => data.permissions !== undefined || data.full_name !== undefined || data.email !== undefined || data.password !== undefined, {
  message: "Aucune modification fournie.",
});

async function getManageableTarget(service: ReturnType<typeof adminClient>, companyId: string, actorRole: string, actorId: string, targetId: string) {
  const { data: target, error } = await service.from("company_members")
    .select("role,manager_id").eq("company_id",companyId).eq("user_id",targetId).maybeSingle();
  if (error) throw error;
  if (!target) return { target: null, error: "Membre introuvable." };
  if (actorRole === "super_admin" && target.role !== "company_admin") return { target: null, error: "Le propriétaire peut gérer uniquement les administrateurs." };
  if (actorRole === "company_admin" && (target.role === "company_admin" || target.manager_id !== actorId)) return { target: null, error: "Vous pouvez gérer uniquement vos agents directs." };
  return { target, error: null };
}

export async function PATCH(request: Request) {
  try {
    const { supabase, user, companyId, role: actorRole } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !["super_admin","company_admin"].includes(actorRole ?? "")) return NextResponse.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });
    if (!(await hasModuleAccess(supabase,user.id,companyId,actorRole,"team",true))) return NextResponse.json({ error: "Gestion de equipe non autorisee." }, { status: 403 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    if (parsed.data.user_id === user.id) return NextResponse.json({ error: "Vous ne pouvez pas modifier votre propre compte ici." }, { status: 400 });
    const service = adminClient();
    const { target, error: targetMessage } = await getManageableTarget(service,companyId,actorRole,user.id,parsed.data.user_id);
    if (!target) return NextResponse.json({ error: targetMessage }, { status: 403 });

    if (parsed.data.permissions) {
      const { data: ownPermissions } = await service.from("module_permissions").select("module_key,can_manage").eq("company_id",companyId).eq("user_id",user.id);
      const allowed = new Set((ownPermissions ?? []).filter(p => p.can_manage).map(p => p.module_key));
      if (actorRole === "company_admin" && parsed.data.permissions.some(p => p.module_key === "appearance" || (ownPermissions?.length && !allowed.has(p.module_key)))) {
        return NextResponse.json({ error: "Délégation supérieure à vos propres droits ou module réservé à l’administrateur." }, { status: 403 });
      }
      const rows = parsed.data.permissions.map(p => ({
        company_id: companyId, user_id: parsed.data.user_id, module_key: p.module_key,
        can_view: p.can_view, can_manage: p.can_manage && p.can_view,
        granted_by: user.id, updated_at: new Date().toISOString(),
      }));
      const { error } = await service.from("module_permissions").upsert(rows,{onConflict:"company_id,user_id,module_key"});
      if (error) throw error;
    }

    const authUpdates: { email?: string; email_confirm?: boolean; password?: string; user_metadata?: Record<string,string> } = {};
    if (parsed.data.email) {
      authUpdates.email = parsed.data.email;
      authUpdates.email_confirm = true;
    }
    if (parsed.data.password) authUpdates.password = parsed.data.password;
    if (parsed.data.full_name || parsed.data.email) {
      const { data: current } = await service.auth.admin.getUserById(parsed.data.user_id);
      authUpdates.user_metadata = { ...(current.user?.user_metadata ?? {}), ...(parsed.data.full_name ? {full_name:parsed.data.full_name} : {}) };
    }
    if (Object.keys(authUpdates).length) {
      const { error } = await service.auth.admin.updateUserById(parsed.data.user_id,authUpdates);
      if (error) throw error;
    }
    if (parsed.data.full_name) {
      const { error } = await service.from("profiles").upsert({id:parsed.data.user_id,full_name:parsed.data.full_name});
      if (error) throw error;
    }
    return NextResponse.json({ success: true, message: "Informations et autorisations mises à jour." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de modifier le membre." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, user, companyId, role: actorRole } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !["super_admin","company_admin"].includes(actorRole ?? "")) return NextResponse.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });
    if (!(await hasModuleAccess(supabase,user.id,companyId,actorRole,"team",true))) return NextResponse.json({ error: "Gestion de equipe non autorisee." }, { status: 403 });
    const body = await request.json();
    const targetId = z.string().uuid().safeParse(body?.user_id);
    if (!targetId.success || targetId.data === user.id) return NextResponse.json({ error: "Compte cible invalide." }, { status: 400 });
    const service = adminClient();
    const { target, error: targetMessage } = await getManageableTarget(service,companyId,actorRole,user.id,targetId.data);
    if (!target) return NextResponse.json({ error: targetMessage }, { status: 403 });
    if (target.role === "company_admin") {
      const { data: agents, error } = await service.from("company_members").select("user_id").eq("company_id",companyId).eq("manager_id",targetId.data).limit(1);
      if (error) throw error;
      if (agents?.length) return NextResponse.json({ error: "Cet administrateur possède encore des agents. Supprimez ou réaffectez ses agents avant de supprimer son compte." }, { status: 409 });
    }
    const { error } = await service.auth.admin.deleteUser(targetId.data);
    if (error) throw error;
    return NextResponse.json({ success: true, message: "Compte supprimé définitivement." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de supprimer le compte." }, { status: 500 });
  }
}
