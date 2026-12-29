"use client";

import { useEffect, useMemo } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

type Props = {
  latitude: number;
  longitude: number;
  radius: number;
  onChange: (latitude: number, longitude: number) => void;
};

function MapSizeSync() {
  const map = useMap();

  useEffect(() => {
    let frame = 0;
    const refresh = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        map.invalidateSize({ animate: false, pan: false });
      });
    };

    // The map is mounted inside an animated modal; refresh after its dimensions settle.
    refresh();
    const observer = new ResizeObserver(refresh);
    observer.observe(map.getContainer());
    const parent = map.getContainer().parentElement;
    if (parent) observer.observe(parent);
    window.addEventListener("resize", refresh);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", refresh);
    };
  }, [map]);

  return null;
}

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
        <div>
          <p className="text-sm font-bold text-slate-800">Sélectionnez le centre sur la carte</p>
          <p className="text-xs text-slate-500">Cliquez sur la carte pour déplacer la zone.</p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
          Rayon : {radius.toLocaleString("fr-FR")} m
        </span>
      </div>
      <div className="h-[330px] w-full">
        <MapContainer
          center={center}
          zoom={13}
          scrollWheelZoom
          className="geofence-map h-full w-full"
          style={{ height: "100%", width: "100%" }}
        >
          <MapSizeSync />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            keepBuffer={3}
            updateWhenIdle={false}
          />
          <ClickToChoose onChange={onChange} />
          <Circle
            center={center}
            radius={radius}
            pathOptions={{ color: "#2563eb", weight: 2, fillColor: "#3b82f6", fillOpacity: 0.16 }}
          />
          <CircleMarker
            center={center}
            radius={7}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: "#1d4ed8", fillOpacity: 1 }}
          />
        </MapContainer>
      </div>
    </div>
  );
}
