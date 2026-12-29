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
  const token = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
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
    .select("id,company_id,ingestion_token_hash")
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
  const { error: insertError } = await admin.from("gps_positions").insert({
    company_id: device.company_id,
    vehicle_id: vehicle.id,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    speed_kmh: parsed.data.speed_kmh,
    heading: parsed.data.heading ?? null,
    recorded_at: recordedAt,
    source: "live",
  });
  if (insertError) return NextResponse.json({ error: "Could not save GPS position." }, { status: 500 });

  const status = parsed.data.speed_kmh > 3 ? "moving" : "stopped";
  const { error: updateError } = await admin.from("vehicles").update({ status }).eq("id", vehicle.id).eq("company_id", device.company_id);
  if (updateError) return NextResponse.json({ error: "Position saved, but vehicle status update failed." }, { status: 500 });

  await admin.from("gps_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", device.id);
  return NextResponse.json({ success: true, vehicle_id: vehicle.id, recorded_at: recordedAt }, { status: 201 });
}
