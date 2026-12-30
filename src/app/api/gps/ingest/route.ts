import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

const positionSchema = z.object({
  imei: z.string().trim().min(8).max(32),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speed_kmh: z.number().min(0).max(500).optional().default(0),
  heading: z.number().min(0).max(360).optional(),
  fuel_level_pct: z.number().min(0).max(100).optional(),
  fuel_liters: z.number().min(0).max(10000).optional(),
  odometer_km: z.number().min(0).max(10000000).optional(),
  engine_on: z.boolean().optional(),
  battery_voltage: z.number().min(0).max(100).optional(),
  coolant_temp_c: z.number().min(-50).max(250).optional(),
  engine_rpm: z.number().int().min(0).max(30000).optional(),
  harsh_acceleration: z.boolean().optional(),
  harsh_braking: z.boolean().optional(),
  harsh_cornering: z.boolean().optional(),
  recorded_at: z.string().datetime({ offset: true }).optional(),
});

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token.length < 32) return NextResponse.json({ error: "Unauthorized device." }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "GPS ingestion is not configured." }, { status: 503 });

  const parsed = positionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid GPS payload." }, { status: 400 });

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data: device, error: deviceError } = await admin
    .from("gps_devices")
    .select("id,company_id,workspace_owner_id,ingestion_token_hash")
    .eq("imei", parsed.data.imei)
    .maybeSingle();
  if (deviceError) return NextResponse.json({ error: "Unable to validate GPS device." }, { status: 500 });
  if (!device?.ingestion_token_hash) return NextResponse.json({ error: "Unknown or unprovisioned GPS device." }, { status: 401 });

  const expected = Buffer.from(device.ingestion_token_hash, "hex");
  const received = Buffer.from(tokenHash, "hex");
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return NextResponse.json({ error: "Unauthorized device." }, { status: 401 });
  }

  const { data: vehicle, error: vehicleError } = await admin
    .from("vehicles")
    .select("id")
    .eq("gps_device_id", device.id)
    .eq("company_id", device.company_id)
    .maybeSingle();
  if (vehicleError) return NextResponse.json({ error: "Unable to resolve vehicle." }, { status: 500 });
  if (!vehicle) return NextResponse.json({ error: "This GPS device is not assigned to a vehicle." }, { status: 409 });

  const recordedAt = parsed.data.recorded_at ?? new Date().toISOString();
  const [previousResult, geofenceResult] = await Promise.all([
    admin.from("gps_positions")
      .select("latitude,longitude,recorded_at,engine_on")
      .eq("company_id", device.company_id)
      .eq("workspace_owner_id", device.workspace_owner_id)
      .eq("vehicle_id", vehicle.id)
      .eq("source", "live")
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin.from("geofences")
      .select("id,name,shape")
      .eq("company_id", device.company_id)
      .eq("workspace_owner_id", device.workspace_owner_id),
  ]);
  let previous = previousResult.data;
  if (previousResult.error && ["42703", "PGRST204"].includes(previousResult.error.code ?? "")) {
    const legacyPrevious = await admin.from("gps_positions")
      .select("latitude,longitude,recorded_at")
      .eq("company_id", device.company_id)
      .eq("workspace_owner_id", device.workspace_owner_id)
      .eq("vehicle_id", vehicle.id)
      .eq("source", "live")
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    previous = legacyPrevious.data ? { ...legacyPrevious.data, engine_on: null } : null;
  } else if (previousResult.error) {
    return NextResponse.json({ error: "Unable to load previous GPS position." }, { status: 500 });
  }
  const { data: geofences, error: geofenceError } = geofenceResult;
  if (geofenceError) return NextResponse.json({ error: "Unable to load geofences." }, { status: 500 });

  const basePosition = {
    company_id: device.company_id,
    workspace_owner_id: device.workspace_owner_id,
    vehicle_id: vehicle.id,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    speed_kmh: parsed.data.speed_kmh,
    heading: parsed.data.heading ?? null,
    recorded_at: recordedAt,
    source: "live",
  };
  const { error: telemetryInsertError } = await admin.from("gps_positions").insert({
    ...basePosition,
    fuel_level_pct: parsed.data.fuel_level_pct ?? null,
    fuel_liters: parsed.data.fuel_liters ?? null,
    odometer_km: parsed.data.odometer_km ?? null,
    engine_on: parsed.data.engine_on ?? null,
    battery_voltage: parsed.data.battery_voltage ?? null,
    coolant_temp_c: parsed.data.coolant_temp_c ?? null,
    engine_rpm: parsed.data.engine_rpm ?? null,
    harsh_acceleration: parsed.data.harsh_acceleration ?? false,
    harsh_braking: parsed.data.harsh_braking ?? false,
    harsh_cornering: parsed.data.harsh_cornering ?? false,
  });
  let insertError = telemetryInsertError;
  // Keep basic GPS tracking operational if the optional telematics migration
  // has not been applied yet. Fuel/engine fields become available after migration 0011.
  if (insertError && ["42703", "PGRST204"].includes(insertError.code ?? "")) {
    const legacyInsert = await admin.from("gps_positions").insert(basePosition);
    insertError = legacyInsert.error;
  }
  if (insertError) {
    return NextResponse.json({
      error: "Could not save GPS position.",
      detail: insertError.message,
      code: insertError.code,
    }, { status: 500 });
  }

  // Update the device heartbeat immediately after persisting a position.
  // Later geofence/trip automation errors must not make a connected tracker
  // appear as if it has never sent a signal.
  const { error: heartbeatError } = await admin.from("gps_devices")
    .update({ last_seen_at: recordedAt })
    .eq("id", device.id);
  if (heartbeatError) {
    return NextResponse.json({
      error: "Position saved, but device heartbeat update failed.",
      detail: heartbeatError.message,
      code: heartbeatError.code,
    }, { status: 500 });
  }

  const distanceMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const rad = (value: number) => value * Math.PI / 180;
    const dLat = rad(lat2 - lat1);
    const dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const transitions = (geofences ?? []).flatMap((geofence) => {
    const shape = geofence.shape as {
      type?: string;
      center?: { latitude?: number; longitude?: number };
      radius_m?: number;
      zone_type?: "authorized" | "restricted";
    } | null;
    const assignedVehicleIds = Array.isArray((shape as { vehicle_ids?: unknown } | null)?.vehicle_ids) ? (shape as { vehicle_ids: string[] }).vehicle_ids : [];
    if (assignedVehicleIds.length > 0 && !assignedVehicleIds.includes(vehicle.id)) return [];
    if (!previous || shape?.type !== "circle"
      || typeof shape.center?.latitude !== "number"
      || typeof shape.center?.longitude !== "number"
      || typeof shape.radius_m !== "number") return [];
    const wasInside = distanceMeters(
      previous.latitude, previous.longitude,
      shape.center.latitude, shape.center.longitude,
    ) <= shape.radius_m;
    const isInside = distanceMeters(
      parsed.data.latitude, parsed.data.longitude,
      shape.center.latitude, shape.center.longitude,
    ) <= shape.radius_m;
    if (wasInside === isInside) return [];
    if (shape.zone_type === "restricted" && !isInside) return [];
    if (shape.zone_type !== "restricted" && isInside) return [];
    return [{
      company_id: device.company_id,
      workspace_owner_id: device.workspace_owner_id,
      vehicle_id: vehicle.id,
      kind: shape.zone_type === "restricted" ? "geofence_forbidden_enter" : "geofence_exit",
      message: shape.zone_type === "restricted"
        ? `ALERTE : le véhicule est entré dans la zone interdite « ${geofence.name} ».`
        : `Le véhicule est sorti de la zone autorisée « ${geofence.name} ».`,
    }];
  });

  if (transitions.length) {
    const { error: alertError } = await admin.from("alerts").insert(transitions);
    if (alertError) return NextResponse.json({ error: "Position saved, but geofence alert creation failed." }, { status: 500 });
  }


  // Detect engine start outside this administrator's own working schedule.
  // The event is emitted only on an OFF -> ON transition, never on every GPS ping.
  if (previous?.engine_on === false && parsed.data.engine_on === true) {
    const { data: schedule, error: scheduleError } = await admin.from("fleet_working_hours")
      .select("work_days,holidays,start_time,end_time,timezone,alert_engine_outside_hours,alert_engine_non_working_days")
      .eq("company_id", device.company_id)
      .eq("workspace_owner_id", device.workspace_owner_id)
      .maybeSingle();
    if (scheduleError && scheduleError.code !== "42P01") {
      return NextResponse.json({ error: "Unable to load fleet working hours." }, { status: 500 });
    }
    if (schedule) {
      const localParts = new Intl.DateTimeFormat("en-US", {
        timeZone: schedule.timezone,
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(new Date(recordedAt));
      const part = (type: string) => localParts.find((item) => item.type === type)?.value ?? "";
      const weekdayIndex: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const localDay = weekdayIndex[part("weekday")];
      const localMinutes = Number(part("hour")) * 60 + Number(part("minute"));
      const localDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: schedule.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(recordedAt));
      const isHoliday = ((schedule.holidays ?? []) as string[]).includes(localDate);
      const toMinutes = (value: string) => {
        const [hours, minutes] = value.split(":").map(Number);
        return hours * 60 + minutes;
      };
      const startMinutes = toMinutes(schedule.start_time);
      const endMinutes = toMinutes(schedule.end_time);
      const workDays = (schedule.work_days ?? []) as number[];
      const isWorkDay = workDays.includes(localDay);
      const isWithinHours = startMinutes < endMinutes
        ? isWorkDay && localMinutes >= startMinutes && localMinutes < endMinutes
        : (isWorkDay && localMinutes >= startMinutes)
          || (workDays.includes((localDay + 6) % 7) && localMinutes < endMinutes);

      let scheduleAlert: { kind: string; message: string } | null = null;
      if ((isHoliday || (!isWorkDay && !isWithinHours)) && schedule.alert_engine_non_working_days) {
        scheduleAlert = {
          kind: "engine_on_non_working_day",
          message: isHoliday
            ? "Le moteur a été démarré pendant un jour férié ou une fermeture exceptionnelle."
            : "Le moteur a été démarré un jour non travaillé selon le planning de votre entreprise.",
        };
      } else if (!isHoliday && !isWithinHours && schedule.alert_engine_outside_hours) {
        scheduleAlert = {
          kind: "engine_on_outside_hours",
          message: "Le moteur a été démarré en dehors des horaires de travail configurés.",
        };
      }
      if (scheduleAlert) {
        const since = new Date(new Date(recordedAt).getTime() - 15 * 60 * 1000).toISOString();
        const { data: recent, error: recentError } = await admin.from("alerts")
          .select("id")
          .eq("company_id", device.company_id)
          .eq("workspace_owner_id", device.workspace_owner_id)
          .eq("vehicle_id", vehicle.id)
          .eq("kind", scheduleAlert.kind)
          .gte("created_at", since)
          .limit(1);
        if (recentError) return NextResponse.json({ error: "Unable to check recent working-hours alerts." }, { status: 500 });
        if (!recent?.length) {
          const { error: alertError } = await admin.from("alerts").insert({
            company_id: device.company_id,
            workspace_owner_id: device.workspace_owner_id,
            vehicle_id: vehicle.id,
            kind: scheduleAlert.kind,
            message: scheduleAlert.message,
          });
          if (alertError) return NextResponse.json({ error: "Position saved, but working-hours alert creation failed." }, { status: 500 });
        }
      }
    }
  }

  const status = parsed.data.speed_kmh > 3 ? "moving" : "stopped";
  const vehicleUpdate: Record<string, unknown> = { status };
  if (parsed.data.odometer_km !== undefined) vehicleUpdate.odometer_km = parsed.data.odometer_km;
  const { error: updateError } = await admin.from("vehicles").update(vehicleUpdate).eq("id", vehicle.id).eq("company_id", device.company_id);
  if (updateError) return NextResponse.json({ error: "Position saved, but vehicle status update failed." }, { status: 500 });

  const { data: activeTrip, error: activeTripError } = await admin.from("trips").select("id,distance_km,last_movement_at,started_at").eq("company_id", device.company_id).eq("vehicle_id", vehicle.id).eq("source", "gps").is("ended_at", null).order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (activeTripError) return NextResponse.json({ error: "Unable to read active trip." }, { status: 500 });
  if (parsed.data.speed_kmh >= 5 && !activeTrip) {
    const { error: startTripError } = await admin.from("trips").insert({ company_id: device.company_id, workspace_owner_id: device.workspace_owner_id, vehicle_id: vehicle.id, started_at: recordedAt, distance_km: 0, source: "gps", last_movement_at: recordedAt, start_latitude: parsed.data.latitude, start_longitude: parsed.data.longitude, end_latitude: parsed.data.latitude, end_longitude: parsed.data.longitude });
    if (startTripError) return NextResponse.json({ error: "Unable to start automatic trip." }, { status: 500 });
  } else if (parsed.data.speed_kmh >= 5 && activeTrip) {
    // Reject stale/out-of-order packets and implausible GPS jumps from trip totals.
    const previousAt = previous ? new Date(previous.recorded_at).getTime() : NaN;
    const currentAt = new Date(recordedAt).getTime();
    const elapsedHours = (currentAt - previousAt) / 3_600_000;
    const deltaKm = previous && Number.isFinite(elapsedHours) && elapsedHours > 0
      ? distanceMeters(previous.latitude, previous.longitude, parsed.data.latitude, parsed.data.longitude) / 1000
      : 0;
    const plausible = elapsedHours > 0 && deltaKm <= Math.max(0.5, elapsedHours * 180);
    const { error: distanceError } = await admin.from("trips").update({
      distance_km: Number(activeTrip.distance_km ?? 0) + (plausible ? deltaKm : 0),
      last_movement_at: recordedAt,
      end_latitude: parsed.data.latitude,
      end_longitude: parsed.data.longitude,
    }).eq("id", activeTrip.id).eq("company_id", device.company_id);
    if (distanceError) return NextResponse.json({ error: "Unable to update automatic trip distance." }, { status: 500 });
  } else if (parsed.data.speed_kmh <= 3 && activeTrip) {
    const lastMovement = new Date(activeTrip.last_movement_at ?? activeTrip.started_at).getTime();
    const stoppedLongEnough = Number.isFinite(lastMovement) && new Date(recordedAt).getTime() - lastMovement >= 3 * 60 * 1000;
    if (stoppedLongEnough) {
      const { error: endTripError } = await admin.from("trips").update({ ended_at: recordedAt, end_latitude: parsed.data.latitude, end_longitude: parsed.data.longitude }).eq("id", activeTrip.id).eq("company_id", device.company_id);
      if (endTripError) return NextResponse.json({ error: "Unable to finish automatic trip." }, { status: 500 });
    }
  }

  const drivingEvents: [string, string][] = [
    ...(parsed.data.harsh_acceleration ? [["harsh_acceleration", "Accélération brusque détectée."] as [string, string]] : []),
    ...(parsed.data.harsh_braking ? [["harsh_braking", "Freinage brusque détecté."] as [string, string]] : []),
    ...(parsed.data.harsh_cornering ? [["harsh_cornering", "Virage brusque détecté."] as [string, string]] : []),
    ...(parsed.data.engine_on === false && parsed.data.speed_kmh > 3 ? [["engine_off_movement", "Mouvement détecté alors que le moteur est déclaré éteint (alerte antivol)."] as [string, string]] : []),
    ...(parsed.data.speed_kmh > 120 ? [["overspeed", "Excès de vitesse détecté : " + Math.round(parsed.data.speed_kmh) + " km/h (seuil : 120 km/h)."] as [string, string]] : []),
    ...(parsed.data.battery_voltage !== undefined && parsed.data.battery_voltage < 11.8 ? [["low_battery", "Tension batterie faible : " + parsed.data.battery_voltage.toFixed(1) + " V."] as [string, string]] : []),
    ...(parsed.data.coolant_temp_c !== undefined && parsed.data.coolant_temp_c >= 110 ? [["engine_overheat", "Température moteur élevée : " + Math.round(parsed.data.coolant_temp_c) + " °C."] as [string, string]] : []),
    ...(parsed.data.fuel_level_pct !== undefined && parsed.data.fuel_level_pct <= 10 ? [["low_fuel", "Niveau de carburant critique : " + Math.round(parsed.data.fuel_level_pct) + " %."] as [string, string]] : []),
  ];
  if (drivingEvents.length) {
    const since = new Date(new Date(recordedAt).getTime() - 15 * 60 * 1000).toISOString();
    const { data: recentAlerts, error: recentError } = await admin.from("alerts")
      .select("kind").eq("company_id", device.company_id).eq("vehicle_id", vehicle.id)
      .in("kind", drivingEvents.map(([kind]) => kind)).gte("created_at", since);
    if (recentError) return NextResponse.json({ error: "Unable to check recent alerts." }, { status: 500 });
    const recentKinds = new Set((recentAlerts ?? []).map(alert => alert.kind));
    const freshEvents = drivingEvents.filter(([kind]) => !recentKinds.has(kind));
    if (freshEvents.length) {
      const { error: drivingAlertError } = await admin.from("alerts").insert(freshEvents.map(([kind, message]) => ({ company_id: device.company_id, workspace_owner_id: device.workspace_owner_id, vehicle_id: vehicle.id, kind, message })));
      if (drivingAlertError) return NextResponse.json({ error: "Position saved, but driving alert creation failed." }, { status: 500 });
    }
  }

  return NextResponse.json({ success: true, vehicle_id: vehicle.id, recorded_at: recordedAt, geofence_events: transitions.length, driving_events: drivingEvents.length }, { status: 201 });
}
