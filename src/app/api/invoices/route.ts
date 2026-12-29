import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const schema = z.object({
  customer_name: z.string().trim().min(2).max(120),
  customer_email: z.string().trim().email().max(254).optional().or(z.literal("")),
  description: z.string().trim().min(2).max(500),
  amount: z.number().positive().max(100000000),
  currency: z.enum(["EUR","MAD","USD"]).default("EUR"),
  due_at: z.string().datetime().optional().nullable(),
  status: z.enum(["draft","issued","paid","overdue","cancelled"]).default("issued"),
  template_key: z.enum(["gps","rental","service"]).default("gps"),
  seller_name: z.string().trim().max(120).nullable().optional(),
  seller_address: z.string().trim().max(500).nullable().optional(),
  seller_phone: z.string().trim().max(80).nullable().optional(),
  seller_tax_id: z.string().trim().max(120).nullable().optional(),
  seller_logo_url: z.string().trim().max(2048).nullable().optional(),
  seller_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#2563eb"),
});

export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase,user.id,companyId,role,"invoices",false))) return NextResponse.json({ error: "Accès au module Factures non autorisé." }, { status: 403 });
    const { data, error } = await supabase.from("invoices")
      .select("id,invoice_number,customer_name,customer_email,description,amount,currency,status,issued_at,due_at,document_url,template_key,seller_name,seller_address,seller_phone,seller_tax_id,seller_logo_url,seller_color")
      .eq("company_id", companyId).order("issued_at", { ascending: false });
    if (error) throw error;
    const canManage = await hasModuleAccess(supabase,user.id,companyId,role,"invoices",true);
    return NextResponse.json({ invoices: data ?? [], canManage });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase,user.id,companyId,role,"invoices",true))) return NextResponse.json({ error: "Vous ne disposez pas du droit de gérer les factures." }, { status: 403 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const stamp = new Date().toISOString().replace(/[-:TZ.]/g,"").slice(0,14);
    const invoice_number = `FP-${stamp}-${crypto.randomUUID().slice(0,4).toUpperCase()}`;
    const { data, error } = await supabase.from("invoices").insert({
      company_id: companyId, invoice_number, ...parsed.data,
      customer_email: parsed.data.customer_email || null,
      due_at: parsed.data.due_at || null,
    }).select("id,invoice_number,customer_name,customer_email,description,amount,currency,status,issued_at,due_at,template_key,seller_name,seller_address,seller_phone,seller_tax_id,seller_logo_url,seller_color").single();
    if (error) throw error;
    return NextResponse.json({ invoice: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de créer la facture." }, { status: 500 });
  }
}

const updateSchema = z.object({ id: z.string().uuid(), status: z.enum(["draft","issued","paid","overdue","cancelled"]) });
export async function PATCH(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase,user.id,companyId,role,"invoices",true))) return NextResponse.json({ error: "Vous ne disposez pas du droit de gérer les factures." }, { status: 403 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Données invalides." }, { status: 400 });
    const { data, error } = await supabase.from("invoices").update({ status: parsed.data.status }).eq("company_id", companyId).eq("id", parsed.data.id)
      .select("id,invoice_number,status").single();
    if (error) throw error;
    return NextResponse.json({ invoice: data });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de modifier la facture." }, { status: 500 });
  }
}
