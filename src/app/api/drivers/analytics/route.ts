import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const eventWeights: Record<string, number> = { overspeed: 5, harsh_braking: 3, harsh_acceleration: 2, harsh_cornering: 2 };
export async function GET() {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase,user.id,companyId,role,"drivers",false))) return NextResponse.json({ error: "Accès aux analyses conducteurs non autorisé." }, { status: 403 });
    const since = new Date(Date.now()-30*24*60*60*1000).toISOString();\n    const [driversResult,vehiclesResult,tripsResult,alertsResult] = await Promise.all([
      supabase.from("drivers").select("id,full_name").eq("company_id",companyId),
      supabase.from("vehicles").select("id,registration,assigned_driver_id").eq("company_id",companyId),
      supabase.from("trips").select("vehicle_id,started_at,ended_at").eq("company_id",companyId).gte("started_at",since).order("started_at",{ascending:false}).limit(3000),
      supabase.from("alerts").select("vehicle_id,kind,created_at").eq("company_id",companyId).in("kind",Object.keys(eventWeights)).gte("created_at",since).order("created_at",{ascending:false}).limit(5000),
    ]);
    for (const result of [driversResult,vehiclesResult,tripsResult,alertsResult]) if(result.error) throw result.error;
    const vehicles=vehiclesResult.data??[], trips=tripsResult.data??[], alerts=alertsResult.data??[];
    const analytics=(driversResult.data??[]).map(driver=>{
      const assigned=vehicles.filter(v=>v.assigned_driver_id===driver.id);
      const vehicleIds=new Set(assigned.map(v=>v.id));
      const driverTrips=trips.filter(t=>vehicleIds.has(t.vehicle_id));
      const drivingMinutes=driverTrips.reduce((sum,t)=>{
        if(!t.ended_at)return sum;
        const duration=(new Date(t.ended_at).getTime()-new Date(t.started_at).getTime())/60000;
        return sum+(duration>0&&duration<24*60?duration:0);
      },0);
      const events=alerts.filter(a=>a.vehicle_id&&vehicleIds.has(a.vehicle_id));
      const counts={overspeed:0,harsh_braking:0,harsh_acceleration:0,harsh_cornering:0};
      for(const event of events) if(event.kind in counts) counts[event.kind as keyof typeof counts]++;
      const penalty=counts.overspeed*5+counts.harsh_braking*3+counts.harsh_acceleration*2+counts.harsh_cornering*2;
      return {id:driver.id,full_name:driver.full_name,vehicles:assigned.map(v=>v.registration),trips:driverTrips.length,driving_minutes:Math.round(drivingMinutes),events:counts,total_events:events.length,score:Math.max(0,100-penalty)};
    }).sort((a,b)=>b.score-a.score);
    return NextResponse.json({ drivers:analytics, period_days:30, scoring_note:"Score indicatif calculé sur les alertes enregistrées et les trajets terminés des véhicules affectés. Les alertes sont dédupliquées par fenêtre de 15 minutes." });
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Erreur d'analyse."},{status:500});
  }
}
