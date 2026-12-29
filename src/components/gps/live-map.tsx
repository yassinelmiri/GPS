"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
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
  vehicles: { registration: string; make: string | null; model: string | null } | null;
};

function FitPositions({ positions }: { positions: LivePosition[] }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length > 0) {
      const bounds = positions.map((p) => [p.latitude, p.longitude] as [number, number]);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }, [map, positions]);
  return null;
}

export default function LiveMap({ positions }: { positions: LivePosition[] }) {
  const center: LatLngExpression = positions.length
    ? [positions[0].latitude, positions[0].longitude]
    : [33.5731, -7.5898];
  return (
    <MapContainer center={center} zoom={positions.length ? 12 : 5} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitPositions positions={positions} />
      {positions.map((position) => (
        <CircleMarker key={position.vehicle_id} center={[position.latitude, position.longitude]} radius={9}
          pathOptions={{ color: "#ffffff", weight: 2, fillColor: position.speed_kmh && position.speed_kmh > 3 ? "#16a34a" : "#2563eb", fillOpacity: 1 }}>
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
