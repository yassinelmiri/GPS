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
  const [{ data: previous }, { data: geofences, error: geofenceError }] = await Promise.all([
    admin.from("gps_positions")
      .select("latitude,longitude,recorded_at")
      .eq("vehicle_id", vehicle.id)
      .eq("source", "live")
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin.from("geofences")
      .select("id,name,shape")
      .eq("company_id", device.company_id),
  ]);
  if (geofenceError) return NextResponse.json({ error: "Unable to load geofences." }, { status: 500 });

  const { error: insertError } = await admin.from("gps_positions").insert({
    company_id: device.company_id,
    workspace_owner_id: device.workspace_owner_id,
    vehicle_id: vehicle.id,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    speed_kmh: parsed.data.speed_kmh,
    heading: parsed.data.heading ?? null,
    recorded_at: recordedAt,
    source: "live",
  });
  if (insertError) return NextResponse.json({ error: "Could not save GPS position." }, { status: 500 });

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
    } | null;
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
    return [{
      company_id: device.company_id,
      workspace_owner_id: device.workspace_owner_id,
      vehicle_id: vehicle.id,
      kind: isInside ? "geofence_enter" : "geofence_exit",
      message: isInside
        ? `Le véhicule est entré dans la zone « ${geofence.name} ».`
        : `Le véhicule est sorti de la zone « ${geofence.name} ».`,
    }];
  });

  if (transitions.length) {
    const { error: alertError } = await admin.from("alerts").insert(transitions);
    if (alertError) return NextResponse.json({ error: "Position saved, but geofence alert creation failed." }, { status: 500 });
  }

  const status = parsed.data.speed_kmh > 3 ? "moving" : "stopped";
  const { error: updateError } = await admin.from("vehicles").update({ status }).eq("id", vehicle.id).eq("company_id", device.company_id);
  if (updateError) return NextResponse.json({ error: "Position saved, but vehicle status update failed." }, { status: 500 });

  await admin.from("gps_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", device.id);

  return NextResponse.json({ success: true, vehicle_id: vehicle.id, recorded_at: recordedAt, geofence_events: transitions.length }, { status: 201 });
}
