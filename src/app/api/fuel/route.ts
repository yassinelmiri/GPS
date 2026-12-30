import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const schema = z.object({
  vehicle_id: z.string().uuid(),
  logged_at: z.string().datetime({ offset: true }).optional(),
  liters: z.coerce.number().positive().max(10000),
  price_per_liter: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(100000).optional()),
  total_cost: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(10000000).optional()),
  odometer_km: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(10000000).optional()),
  fuel_level_pct: z.preprocess(value => value === null || value === "" ? undefined : value, z.coerce.number().min(0).max(100).optional()),
  station: z.string().trim().max(160).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "fuel", false))) {
      return NextResponse.json({ error: "Accès au module Carburant non autorisé." }, { status: 403 });
    }
    const { data, error } = await supabase.from("fuel_logs")
      .select("id,vehicle_id,logged_at,liters,price_per_liter,total_cost,odometer_km,fuel_level_pct,station,notes,source,vehicles(registration,make,model)")
      .eq("company_id", companyId).order("logged_at", { ascending: false }).limit(500);
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") {
        return NextResponse.json({ fuel_logs: [], migration_required: true });
      }
      throw error;
    }
    const [vehiclesResult, telemetry] = await Promise.all([
      supabase.from("vehicles").select("id,registration,make,model").eq("company_id",companyId),
      supabase.from("gps_positions").select("vehicle_id,fuel_level_pct,recorded_at,odometer_km,engine_on").eq("company_id",companyId).eq("source","live").not("fuel_level_pct","is",null).order("recorded_at",{ascending:false}).limit(5000),
    ]);
    if (vehiclesResult.error) throw vehiclesResult.error;
    const telemetryAvailable = !telemetry.error;
    if (telemetry.error && !["42703","PGRST204","PGRST200"].includes(telemetry.error.code ?? "")) throw telemetry.error;
    const positions = telemetry.data ?? [];
    const vehicles = vehiclesResult.data ?? [];
    const consumption = vehicles.map(vehicle => {
      const rows = (data ?? []).filter(row => row.vehicle_id === vehicle.id && row.odometer_km != null).sort((a,b)=>new Date(a.logged_at).getTime()-new Date(b.logged_at).getTime());
      let liters=0,distance=0;
      for(let i=1;i<rows.length;i++){const km=Number(rows[i].odometer_km)-Number(rows[i-1].odometer_km);if(km>0&&km<100000){liters+=Number(rows[i].liters);distance+=km;}}
      return {vehicle_id:vehicle.id,registration:vehicle.registration,make:vehicle.make,model:vehicle.model,liters,distance_km:distance,liters_per_100km:distance>0?liters/distance*100:null,refuels:rows.length};
    }).sort((a,b)=>(b.liters_per_100km??-1)-(a.liters_per_100km??-1));
    const grouped = new Map<string,typeof positions>();
    for(const p of positions)grouped.set(p.vehicle_id,[...(grouped.get(p.vehicle_id)??[]),p]);
    const suspected_losses = Array.from(grouped.entries()).flatMap(([id,rows])=>{
      const sorted=[...rows].sort((a,b)=>new Date(a.recorded_at).getTime()-new Date(b.recorded_at).getTime());
      const findings:Array<{vehicle_id:string;from:string;to:string;drop_pct:number;message:string}>=[];
      for(let i=1;i<sorted.length;i++){
        const previous=sorted[i-1],current=sorted[i],minutes=(new Date(current.recorded_at).getTime()-new Date(previous.recorded_at).getTime())/60000;
        const drop=Number(previous.fuel_level_pct)-Number(current.fuel_level_pct);
        const km=previous.odometer_km!=null&&current.odometer_km!=null?Number(current.odometer_km)-Number(previous.odometer_km):null;
        if(minutes>0&&minutes<=15&&drop>=12&&current.engine_on===false&&(km===null||km<2)){
          findings.push({vehicle_id:id,from:previous.recorded_at,to:current.recorded_at,drop_pct:Math.round(drop*10)/10,message:`Baisse de carburant de ${Math.round(drop)} % sans déplacement significatif — vérification recommandée.`});
        }
      }
      return findings.slice(-10);
    }).map(item=>({...item,registration:vehicles.find(v=>v.id===item.vehicle_id)?.registration??"Véhicule"}));
    return NextResponse.json({fuel_logs:data??[],migration_required:false,consumption,suspected_losses,telemetry_available:telemetryAvailable});
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "fuel", true))) {
      return NextResponse.json({ error: "Vous n'avez pas le droit d'ajouter un plein." }, { status: 403 });
    }
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    const { data: vehicle } = await supabase.from("vehicles").select("id").eq("id", parsed.data.vehicle_id).eq("company_id", companyId).maybeSingle();
    if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    const totalCost = parsed.data.total_cost ?? (parsed.data.price_per_liter != null ? parsed.data.liters * parsed.data.price_per_liter : null);
    const { data, error } = await supabase.from("fuel_logs").insert({
      ...parsed.data, company_id: companyId, created_by: user.id,
      source: "manual", total_cost: totalCost,
      station: parsed.data.station || null, notes: parsed.data.notes || null,
    }).select("id,vehicle_id,logged_at,liters,price_per_liter,total_cost,odometer_km,fuel_level_pct,station,notes,source").single();
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") {
        return NextResponse.json({ error: "La base de données n'est pas encore à jour. Appliquez la migration 0011_telematics_fuel_and_driving.sql dans Supabase SQL Editor." }, { status: 503 });
      }
      throw error;
    }
    if (parsed.data.odometer_km != null) {
      const { error: updateError } = await supabase.from("vehicles").update({ odometer_km: parsed.data.odometer_km }).eq("id", vehicle.id).eq("company_id", companyId);
      if (updateError) throw updateError;
    }
    return NextResponse.json({ fuel_log: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
