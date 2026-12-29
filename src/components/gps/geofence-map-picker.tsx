"use client";

import { useMemo } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, useMapEvents } from "react-leaflet";

type Props = {
  latitude: number;
  longitude: number;
  radius: number;
  onChange: (latitude: number, longitude: number) => void;
};

function ClickToChoose({ onChange }: { onChange: Props["onChange"] }) {
  useMapEvents({
    click(event) {
      onChange(Number(event.latlng.lat.toFixed(6)), Number(event.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

export default function GeofenceMapPicker({ latitude, longitude, radius, onChange }: Props) {
  const center = useMemo<[number, number]>(() => [latitude, longitude], [latitude, longitude]);
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div><p className="text-sm font-bold text-slate-800">Sélectionnez le centre sur la carte</p><p className="text-xs text-slate-500">Cliquez sur la carte pour déplacer la zone.</p></div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">Rayon : {radius.toLocaleString("fr-FR")} m</span>
      </div>
      <div className="h-[330px] w-full">
        <MapContainer center={center} zoom={13} scrollWheelZoom className="h-full w-full">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <ClickToChoose onChange={onChange}/>
          <Circle center={center} radius={radius} pathOptions={{ color: "#2563eb", weight: 2, fillColor: "#3b82f6", fillOpacity: 0.16 }}/>
          <CircleMarker center={center} radius={7} pathOptions={{ color: "#ffffff", weight: 2, fillColor: "#1d4ed8", fillOpacity: 1 }}/>
        </MapContainer>
      </div>
    </div>
  );
}
