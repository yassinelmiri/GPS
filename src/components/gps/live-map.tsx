"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Circle, Popup, Polyline, Marker, useMap } from "react-leaflet";
import { divIcon } from "leaflet";
import type { LatLngExpression } from "leaflet";
import "leaflet/dist/leaflet.css";

export type LivePosition = {
  id: number;
  vehicle_id: string;
  latitude: number;
  longitude: number;
  speed_kmh: number | null;
  heading: number | null;
  recorded_at: string;
  total_distance_km?: number;
  fuel_level_pct?: number | null;
  fuel_liters?: number | null;
  odometer_km?: number | null;
  engine_on?: boolean | null;
  battery_voltage?: number | null;
  coolant_temp_c?: number | null;
  engine_rpm?: number | null;
  vehicles: { registration: string; make: string | null; model: string | null; category?: string | null } | null;
};
export type LiveGeofence = {
  id: string;
  name: string;
  shape: { type: "circle"; center: { latitude: number; longitude: number }; radius_m: number };
  vehicle_ids?: string[];
};

function FitPositions({ positions, geofences, historyPositions }: { positions: LivePosition[]; geofences: LiveGeofence[]; historyPositions: LivePosition[] }) {
  const map = useMap();
  useEffect(() => {
    const points = [
      ...positions.map((p) => [p.latitude, p.longitude] as [number, number]),
      ...historyPositions.map((p) => [p.latitude, p.longitude] as [number, number]),
      ...geofences.filter((g) => g.shape?.type === "circle").map((g) => [g.shape.center.latitude, g.shape.center.longitude] as [number, number]),
    ];
    if (points.length > 0) map.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
  }, [map, positions, geofences, historyPositions]);
  return null;
}


function vehicleKind(category?: string | null, make?: string | null, model?: string | null) {
  const value = [category, make, model].filter(Boolean).join(" ").toLowerCase();
  if (/moto|motorcycle|scooter|scoot|bike|motor/.test(value)) return "moto";
  if (/camion|truck|poids lourd|lorry|semi/.test(value)) return "truck";
  if (/bus|autocar|coach/.test(value)) return "bus";
  if (/van|utilitaire|fourgon/.test(value)) return "van";
  return "car";
}

function vehicleMarker(position: LivePosition, selected: boolean) {
  const kind = vehicleKind(position.vehicles?.category, position.vehicles?.make, position.vehicles?.model);
  const angle = Number.isFinite(position.heading) ? Number(position.heading) : 0;
  const body = kind === "moto"
    ? '<path d="M12 29l8-13h12l8 13M20 16l-5-7m17 7 5-7M20 29h12" fill="none" stroke="white" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="31" r="6" fill="#0f172a" stroke="white" stroke-width="3"/><circle cx="44" cy="31" r="6" fill="#0f172a" stroke="white" stroke-width="3"/><path d="M25 13h9l4 5H24z" fill="#e2e8f0"/>'
    : kind === "truck"
      ? '<rect x="7" y="12" width="27" height="19" rx="4" fill="#e2e8f0"/><path d="M34 18h9l7 8v5H34z" fill="#cbd5e1"/><path d="M38 20h4l4 5h-8z" fill="#38bdf8"/><circle cx="17" cy="33" r="5" fill="#0f172a" stroke="white" stroke-width="2.5"/><circle cx="40" cy="33" r="5" fill="#0f172a" stroke="white" stroke-width="2.5"/>'
      : kind === "bus"
        ? '<rect x="13" y="5" width="30" height="31" rx="7" fill="#e2e8f0"/><rect x="17" y="9" width="22" height="10" rx="3" fill="#38bdf8"/><path d="M17 22h22" stroke="#64748b" stroke-width="2"/><circle cx="19" cy="35" r="4" fill="#0f172a" stroke="white" stroke-width="2"/><circle cx="37" cy="35" r="4" fill="#0f172a" stroke="white" stroke-width="2"/>'
        : kind === "van"
          ? '<path d="M7 13q0-5 6-5h20q4 0 7 5l8 10v9H7z" fill="#e2e8f0"/><path d="M35 12v11h10l-7-9q-1-2-3-2" fill="#38bdf8"/><circle cx="17" cy="33" r="5" fill="#0f172a" stroke="white" stroke-width="2.5"/><circle cx="39" cy="33" r="5" fill="#0f172a" stroke="white" stroke-width="2.5"/>'
          : '<path d="M8 24l4-11q1-4 6-4h17q5 0 7 5l4 10v7H8z" fill="#e2e8f0"/><path d="M17 12h18q3 0 4 4l2 6H13l2-7q1-3 2-3" fill="#38bdf8"/><circle cx="17" cy="31" r="5" fill="#0f172a" stroke="white" stroke-width="2.5"/><circle cx="38" cy="31" r="5" fill="#0f172a" stroke="white" stroke-width="2.5"/>';
  const color = (position.speed_kmh ?? 0) > 3 ? "#16a34a" : "#2563eb";
  const html = '<div style="width:48px;height:48px;display:grid;place-items:center;border-radius:50%;background:' + color + ';border:3px solid ' + (selected ? "#f59e0b" : "white") + ';box-shadow:0 5px 12px rgba(15,23,42,.4);transform:rotate(' + angle + 'deg) perspective(500px) rotateX(18deg)"><svg width="44" height="38" viewBox="0 0 56 44" xmlns="http://www.w3.org/2000/svg"><ellipse cx="28" cy="39" rx="22" ry="4" fill="rgba(15,23,42,.25)"/>' + body + '</svg></div>';
  return divIcon({ className: "gps-vehicle-3d-marker", html, iconSize: [48,48], iconAnchor: [24,24] });
}

export default function LiveMap({ positions, geofences = [], selectedVehicleId, onSelectVehicle, historyPositions = [], replayPosition = null }: { positions: LivePosition[]; geofences?: LiveGeofence[]; selectedVehicleId?: string | null; onSelectVehicle?: (position: LivePosition) => void; historyPositions?: LivePosition[]; replayPosition?: LivePosition | null }) {
  const visibleGeofences = geofences.filter((geofence) => !selectedVehicleId || !geofence.vehicle_ids?.length || geofence.vehicle_ids.includes(selectedVehicleId));
  const center: LatLngExpression = positions.length
    ? [positions[0].latitude, positions[0].longitude]
    : visibleGeofences.length
      ? [visibleGeofences[0].shape.center.latitude, visibleGeofences[0].shape.center.longitude]
      : [33.5731, -7.5898];
  return (
    <MapContainer center={center} zoom={positions.length || visibleGeofences.length ? 12 : 5} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitPositions positions={positions} geofences={visibleGeofences} historyPositions={historyPositions} />
      {historyPositions.length > 1 && <><Polyline positions={historyPositions.map(point => [point.latitude, point.longitude] as [number, number])} pathOptions={{ color: "#f59e0b", weight: 6, opacity: 0.9, lineCap: "round", lineJoin: "round" }} /><CircleMarker center={[historyPositions[0].latitude, historyPositions[0].longitude]} radius={8} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#16a34a", fillOpacity: 1 }}><Popup><strong>Départ du trajet</strong><br/>{new Date(historyPositions[0].recorded_at).toLocaleString("fr-FR")}</Popup></CircleMarker><CircleMarker center={[historyPositions[historyPositions.length-1].latitude, historyPositions[historyPositions.length-1].longitude]} radius={8} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#dc2626", fillOpacity: 1 }}><Popup><strong>Fin du trajet</strong><br/>{new Date(historyPositions[historyPositions.length-1].recorded_at).toLocaleString("fr-FR")}</Popup></CircleMarker></>}
      {replayPosition && <CircleMarker center={[replayPosition.latitude, replayPosition.longitude]} radius={10} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#f97316", fillOpacity: 1 }}><Popup><strong>Replay · {replayPosition.vehicles?.registration ?? "Véhicule"}</strong><br />{new Date(replayPosition.recorded_at).toLocaleString("fr-FR")}<br />Vitesse : {Number(replayPosition.speed_kmh ?? 0).toFixed(1)} km/h</Popup></CircleMarker>}
      {visibleGeofences.filter((g) => g.shape?.type === "circle").map((geofence) => (
        <Circle key={geofence.id}
          center={[geofence.shape.center.latitude, geofence.shape.center.longitude]}
          radius={geofence.shape.radius_m}
          pathOptions={{ color: "#7c3aed", weight: 2, fillColor: "#8b5cf6", fillOpacity: 0.12, dashArray: "6 6" }}>
          <Popup><strong>{geofence.name}</strong><br />Zone circulaire · Rayon {geofence.shape.radius_m} m</Popup>
        </Circle>
      ))}
      {positions.map((position) => (
        <Marker key={position.vehicle_id} position={[position.latitude, position.longitude]} icon={vehicleMarker(position, selectedVehicleId === position.vehicle_id)}
          eventHandlers={{ click: () => onSelectVehicle?.(position) }}>
          <Popup>
            <strong>{position.vehicles?.registration ?? "Véhicule"}</strong><br />
            {[position.vehicles?.make, position.vehicles?.model].filter(Boolean).join(" ")}<br />
            Type : {position.vehicles?.category || vehicleKind(position.vehicles?.category, position.vehicles?.make, position.vehicles?.model)}<br />
            Vitesse : {Number(position.speed_kmh ?? 0).toFixed(1)} km/h<br />
            Cap : {Number(position.heading ?? 0).toFixed(0)}°<br />
            Dernière position : {new Date(position.recorded_at).toLocaleString("fr-FR")}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
