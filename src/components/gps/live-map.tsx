"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Circle, Popup, Polyline, useMap } from "react-leaflet";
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
  vehicles: { registration: string; make: string | null; model: string | null } | null;
};
export type LiveGeofence = {
  id: string;
  name: string;
  shape: { type: "circle"; center: { latitude: number; longitude: number }; radius_m: number };
};

function FitPositions({ positions, geofences }: { positions: LivePosition[]; geofences: LiveGeofence[] }) {
  const map = useMap();
  useEffect(() => {
    const points = [
      ...positions.map((p) => [p.latitude, p.longitude] as [number, number]),
      ...geofences.filter((g) => g.shape?.type === "circle").map((g) => [g.shape.center.latitude, g.shape.center.longitude] as [number, number]),
    ];
    if (points.length > 0) map.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
  }, [map, positions, geofences]);
  return null;
}

export default function LiveMap({ positions, geofences = [], selectedVehicleId, onSelectVehicle, historyPositions = [], replayPosition = null }: { positions: LivePosition[]; geofences?: LiveGeofence[]; selectedVehicleId?: string | null; onSelectVehicle?: (position: LivePosition) => void; historyPositions?: LivePosition[]; replayPosition?: LivePosition | null }) {
  const center: LatLngExpression = positions.length
    ? [positions[0].latitude, positions[0].longitude]
    : geofences.length
      ? [geofences[0].shape.center.latitude, geofences[0].shape.center.longitude]
      : [33.5731, -7.5898];
  return (
    <MapContainer center={center} zoom={positions.length || geofences.length ? 12 : 5} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitPositions positions={positions} geofences={geofences} />
      {historyPositions.length > 1 && <Polyline positions={historyPositions.map(point => [point.latitude, point.longitude] as [number, number])} pathOptions={{ color: "#f59e0b", weight: 5, opacity: 0.85 }} /> }
      {replayPosition && <CircleMarker center={[replayPosition.latitude, replayPosition.longitude]} radius={10} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#f97316", fillOpacity: 1 }}><Popup><strong>Replay · {replayPosition.vehicles?.registration ?? "Véhicule"}</strong><br />{new Date(replayPosition.recorded_at).toLocaleString("fr-FR")}<br />Vitesse : {Number(replayPosition.speed_kmh ?? 0).toFixed(1)} km/h</Popup></CircleMarker>}
      {geofences.filter((g) => g.shape?.type === "circle").map((geofence) => (
        <Circle key={geofence.id}
          center={[geofence.shape.center.latitude, geofence.shape.center.longitude]}
          radius={geofence.shape.radius_m}
          pathOptions={{ color: "#7c3aed", weight: 2, fillColor: "#8b5cf6", fillOpacity: 0.12, dashArray: "6 6" }}>
          <Popup><strong>{geofence.name}</strong><br />Zone circulaire · Rayon {geofence.shape.radius_m} m</Popup>
        </Circle>
      ))}
      {positions.map((position) => (
        <CircleMarker key={position.vehicle_id} center={[position.latitude, position.longitude]} radius={selectedVehicleId === position.vehicle_id ? 13 : 9}
          eventHandlers={{ click: () => onSelectVehicle?.(position) }}
          pathOptions={{ color: selectedVehicleId === position.vehicle_id ? "#f59e0b" : "#ffffff", weight: selectedVehicleId === position.vehicle_id ? 4 : 2, fillColor: position.speed_kmh && position.speed_kmh > 3 ? "#16a34a" : "#2563eb", fillOpacity: 1 }}>
          <Popup>
            <strong>{position.vehicles?.registration ?? "Véhicule"}</strong><br />
            {[position.vehicles?.make, position.vehicles?.model].filter(Boolean).join(" ")}<br />
            Vitesse : {Number(position.speed_kmh ?? 0).toFixed(1)} km/h<br />
            Dernière position : {new Date(position.recorded_at).toLocaleString()}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
