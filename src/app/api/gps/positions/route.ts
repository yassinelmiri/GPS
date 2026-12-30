import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";

export async function GET(request: Request) {
  try {
    const { supabase, user, companyId } = await getCurrentCompany();
    const requestUrl = new URL(request.url);
    const historyVehicleId = requestUrl.searchParams.get("vehicle_id");
    const historyMode = requestUrl.searchParams.get("history") === "1";
    const from = requestUrl.searchParams.get("from");
    const to = requestUrl.searchParams.get("to");
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
    let query = supabase
      .from("gps_positions")
      .select("id,vehicle_id,latitude,longitude,speed_kmh,heading,recorded_at,fuel_level_pct,fuel_liters,odometer_km,engine_on,battery_voltage,coolant_temp_c,engine_rpm,vehicles(id,registration,make,model,category)")
      .eq("company_id", companyId)
      .eq("source", "live")
      .order("recorded_at", { ascending: historyMode });
    if (historyVehicleId) query = query.eq("vehicle_id", historyVehicleId);
    if (historyMode && from) query = query.gte("recorded_at", from);
    if (historyMode && to) query = query.lte("recorded_at", to);
    let { data, error } = await query.limit(historyMode ? 5000 : 500);
    // Keep the live map usable on databases where the telematics migration has not
    // been applied yet. Legacy GPS fields are enough to render vehicle positions.
    if (error && (error.code === "42703" || error.code === "PGRST204" || error.code === "PGRST200")) {
      let legacyQuery = supabase
        .from("gps_positions")
        .select("id,vehicle_id,latitude,longitude,speed_kmh,heading,recorded_at,vehicles(id,registration,make,model,category)")
        .eq("company_id", companyId)
        .eq("source", "live")
        .order("recorded_at", { ascending: historyMode });
      if (historyVehicleId) legacyQuery = legacyQuery.eq("vehicle_id", historyVehicleId);
      if (historyMode && from) legacyQuery = legacyQuery.gte("recorded_at", from);
      if (historyMode && to) legacyQuery = legacyQuery.lte("recorded_at", to);
      const legacy = await legacyQuery.limit(historyMode ? 5000 : 500);
      data = (legacy.data ?? []).map(position => ({
        ...position,
        fuel_level_pct: null,
        fuel_liters: null,
        odometer_km: null,
        engine_on: null,
        battery_voltage: null,
        coolant_temp_c: null,
        engine_rpm: null,
      })) as typeof data;
      error = legacy.error;
    }
    if (error) throw error;
    if (historyMode) return NextResponse.json({ positions: data ?? [] });
    const latest = new Map<string, NonNullable<typeof data>[number]>();
    for (const position of data ?? []) {
      if (!latest.has(position.vehicle_id)) latest.set(position.vehicle_id, position);
    }

    const vehicleIds = Array.from(latest.keys());
    const distanceByVehicle = new Map<string, number>();
    if (vehicleIds.length) {
      const { data: trips, error: tripsError } = await supabase
        .from("trips")
        .select("vehicle_id,distance_km")
        .eq("company_id", companyId)
        .in("vehicle_id", vehicleIds);
      if (tripsError) throw tripsError;
      for (const trip of trips ?? []) {
        if (trip.distance_km == null) continue;
        distanceByVehicle.set(
          trip.vehicle_id,
          (distanceByVehicle.get(trip.vehicle_id) ?? 0) + Number(trip.distance_km),
        );
      }
    }

    const positions = Array.from(latest.values()).map(position => ({
      ...position,
      total_distance_km: position.odometer_km ?? distanceByVehicle.get(position.vehicle_id) ?? 0,
    }));
    return NextResponse.json({ positions });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur serveur." }, { status: 500 });
  }
}
