import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getCurrentCompany } from "@/lib/supabase/company";

const schema = z.object({
  work_days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(100).default([]),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  timezone: z.string().trim().min(1).max(64),
  alert_engine_outside_hours: z.boolean(),
  alert_engine_non_working_days: z.boolean(),
}).refine((value) => value.start_time !== value.end_time, {
  message: "L'heure de début et de fin doivent être différentes.",
});

const defaults = {
  work_days: [1, 2, 3, 4, 5],
  holidays: [],
  start_time: "08:00",
  end_time: "18:00",
  timezone: "Africa/Casablanca",
  alert_engine_outside_hours: true,
  alert_engine_non_working_days: true,
};

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuration Supabase Admin manquante.");
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function canManage(role: string | null) {
  return role === "super_admin" || role === "company_admin";
}

function normalizeSettings<T extends { start_time: string; end_time: string }>(value: T) {
  return { ...value, start_time: value.start_time.slice(0, 5), end_time: value.end_time.slice(0, 5) };
}

export async function GET() {
  try {
    const { user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !canManage(role)) {
      return NextResponse.json({ error: "Ces paramètres sont réservés au PROPRIÉTAIRE et aux ADMINISTRATEURS." }, { status: 403 });
    }
    const { data, error } = await serviceClient()
      .from("fleet_working_hours")
      .select("work_days,holidays,start_time,end_time,timezone,alert_engine_outside_hours,alert_engine_non_working_days")
      .eq("company_id", companyId)
      .eq("workspace_owner_id", user.id)
      .maybeSingle();
    if (error) throw error;
    return NextResponse.json({ settings: data ? normalizeSettings(data) : defaults, isCustomized: Boolean(data) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !canManage(role)) {
      return NextResponse.json({ error: "Seul le PROPRIÉTAIRE ou un ADMINISTRATEUR peut modifier les horaires." }, { status: 403 });
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({
      error: parsed.error.issues[0]?.message ?? "Paramètres invalides.",
    }, { status: 400 });
    try {
      new Intl.DateTimeFormat("en", { timeZone: parsed.data.timezone }).format(new Date());
    } catch {
      return NextResponse.json({ error: "Fuseau horaire invalide." }, { status: 400 });
    }
    const { data, error } = await serviceClient()
      .from("fleet_working_hours")
      .upsert({
        company_id: companyId,
        workspace_owner_id: user.id,
        ...parsed.data,
        updated_at: new Date().toISOString(),
      }, { onConflict: "company_id,workspace_owner_id" })
      .select("work_days,holidays,start_time,end_time,timezone,alert_engine_outside_hours,alert_engine_non_working_days")
      .single();
    if (error) throw error;
    return NextResponse.json({ settings: normalizeSettings(data), saved: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible d'enregistrer les horaires." }, { status: 500 });
  }
}
