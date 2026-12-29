import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const schema = z.object({
  dashboard_title: z.string().trim().min(2).max(70),
  dashboard_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logo_url: z.string().trim().max(2048).nullable().optional(),
});
function serviceClient() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key) throw new Error("Configuration Supabase Admin manquante.");
  return createSupabaseClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
}
export async function GET(){
  try{
    const {supabase,user,companyId,role}=await getCurrentCompany();
    if(!user)return NextResponse.json({error:"Authentification requise."},{status:401});
    if(!companyId||!["super_admin","company_admin"].includes(role ?? "")||!(await hasModuleAccess(supabase,user.id,companyId,role,"appearance",false)))return NextResponse.json({error:"La personnalisation est réservée au propriétaire et aux administrateurs autorisés."},{status:403});
    const {data,error}=await serviceClient().from("user_branding").select("dashboard_title,dashboard_color,logo_url").eq("company_id",companyId).eq("user_id",user.id).maybeSingle();
    if(error)throw error;
    if(data) return NextResponse.json({settings:data});
    if(role === "company_admin") return NextResponse.json({settings:{dashboard_title:"TRAKSYLA",dashboard_color:"#dc2626",logo_url:null}});
    const {data:legacy,error:legacyError}=await supabase.from("companies").select("dashboard_title,dashboard_color").eq("id",companyId).single();
    if(legacyError)throw legacyError;
    return NextResponse.json({settings:{...legacy,logo_url:null}});
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Erreur serveur."},{status:500});}
}
export async function PATCH(request:Request){
  try{
    const {supabase,user,companyId,role}=await getCurrentCompany();
    if(!user)return NextResponse.json({error:"Authentification requise."},{status:401});
    if(!companyId||!["super_admin","company_admin"].includes(role ?? "")||!(await hasModuleAccess(supabase,user.id,companyId,role,"appearance",true)))return NextResponse.json({error:"Seul le propriétaire ou l’administrateur autorisé peut personnaliser le dashboard de l’entreprise."},{status:403});
    const parsed=schema.safeParse(await request.json());
    if(!parsed.success)return NextResponse.json({error:"Titre ou couleur invalide."},{status:400});
    const {data,error}=await serviceClient().from("user_branding").upsert({
      company_id:companyId,user_id:user.id,dashboard_title:parsed.data.dashboard_title,
      dashboard_color:parsed.data.dashboard_color,logo_url:parsed.data.logo_url ?? null,updated_at:new Date().toISOString(),
    },{onConflict:"company_id,user_id"}).select("dashboard_title,dashboard_color,logo_url").single();
    if(error)throw error;
    return NextResponse.json({settings:data});
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Impossible d'enregistrer les paramètres."},{status:500});}
}
