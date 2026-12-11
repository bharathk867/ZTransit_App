import L from 'leaflet';
import { useEffect, useMemo } from 'react';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import type { RouteStopItem, VehiclePosition } from '../types/transit.ts';

const CHENNAI_CENTER: [number, number] = [13.0827, 80.2707];

function FitBoundsHelper({
  points,
}: {
  points: Array<[number, number]>;
}) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 15, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(points);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 15, animate: false });
    }
  }, [map, points]);

  return null;
}

function FocusPointHelper({
  center,
  zoom,
}: {
  center: [number, number] | null;
  zoom?: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!center) return;
    map.setView(center, zoom ?? 15, { animate: true });
  }, [center, map, zoom]);
  return null;
}

function createStopDivIcon(label?: string | number, highlight = false) {
  const size = highlight ? 24 : 18;
  const bg = highlight ? '#1D4ED8' : '#0F172A';
  const text = label !== undefined ? String(label) : '';
  return L.divIcon({
    className: 'ztransit-stop-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2px solid #FFFFFF;color:#FFFFFF;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.35);font-family:JetBrains Mono,monospace;">${text}</div>`,
  });
}

function createBusDivIcon(selected: boolean, onTrip: boolean, bearing: number | null) {
  const color = selected ? '#B91C1C' : onTrip ? '#1D4ED8' : '#475569';
  const size = selected ? 30 : 24;
  const rot = bearing !== null ? Math.round(bearing) : 0;
  return L.divIcon({
    className: 'ztransit-bus-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2px solid #FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(15,23,42,0.35);transform:rotate(${rot}deg);">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
    </div>`,
  });
}

export function StopMap({
  lat,
  lon,
  stopName,
  stopId,
}: {
  lat: number;
  lon: number;
  stopName: string;
  stopId: string;
}) {
  const position = useMemo<[number, number]>(() => [lat, lon], [lat, lon]);
  const icon = useMemo(() => createStopDivIcon('', true), []);

  return (
    <div className="h-64 w-full rounded-xl overflow-hidden border border-slate-200">
      <MapContainer
        center={position}
        zoom={15}
        className="h-full w-full"
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FocusPointHelper center={position} zoom={15} />
        <Marker position={position} icon={icon}>
          <Popup>
            <div className="text-xs">
              <div className="font-semibold text-slate-900">{stopName}</div>
              <div className="font-mono text-slate-500 mt-0.5">{stopId}</div>
              <div className="font-mono text-slate-500">
                {lat.toFixed(5)}, {lon.toFixed(5)}
              </div>
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}

export function RouteMap({
  stops,
  shapePoints,
  transitlandPolylines,
  showTransitlandOverlay = false,
  liveVehicles = [],
  selectedStopId,
  resetViewCounter = 0,
  onSelectStop,
}: {
  stops: RouteStopItem[];
  shapePoints?: Array<[number, number]>;
  transitlandPolylines?: Array<Array<[number, number]>>;
  showTransitlandOverlay?: boolean;
  liveVehicles?: VehiclePosition[];
  selectedStopId?: string | null;
  resetViewCounter?: number;
  onSelectStop?: (stopId: string) => void;
}) {
  const polylinePoints = useMemo<Array<[number, number]>>(() => {
    if (shapePoints && shapePoints.length >= 2) return shapePoints;
    return stops.map((s) => [s.stopLat, s.stopLon]);
  }, [shapePoints, stops]);

  const boundsPoints = useMemo<Array<[number, number]>>(() => {
    if (polylinePoints.length >= 2) return polylinePoints;
    return stops.map((s) => [s.stopLat, s.stopLon]);
  }, [polylinePoints, stops]);

  const focusedStopPoint = useMemo<[number, number] | null>(() => {
    if (!selectedStopId) return null;
    const match = stops.find((s) => s.stopId === selectedStopId);
    return match ? [match.stopLat, match.stopLon] : null;
  }, [selectedStopId, stops]);

  const boundsKey = useMemo(
    () => `${boundsPoints.length}-${boundsPoints[0]?.[0] ?? 0}-${resetViewCounter}`,
    [boundsPoints, resetViewCounter]
  );

  return (
    <div className="h-80 sm:h-96 w-full rounded-xl overflow-hidden border border-slate-200">
      <MapContainer
        center={boundsPoints[0] ?? CHENNAI_CENTER}
        zoom={12}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBoundsHelper key={boundsKey} points={boundsPoints} />
        {focusedStopPoint && <FocusPointHelper center={focusedStopPoint} zoom={15} />}

        {/* Road-following casing + primary route polyline */}
        {polylinePoints.length > 1 && (
          <>
            <Polyline
              positions={polylinePoints}
              pathOptions={{ color: '#0F172A', weight: 7, opacity: 0.2 }}
            />
            <Polyline
              positions={polylinePoints}
              pathOptions={{ color: '#1D4ED8', weight: 4, opacity: 0.92 }}
            />
          </>
        )}

        {/* Optional Transitland v2 GeoJSON polyline overlay */}
        {showTransitlandOverlay &&
          transitlandPolylines &&
          transitlandPolylines.map((seg, idx) => (
            <Polyline
              key={`tl-seg-${idx}`}
              positions={seg}
              pathOptions={{
                color: '#059669',
                weight: 3.5,
                opacity: 0.85,
                dashArray: '8 6',
              }}
            />
          ))}

        {/* Stop markers along route */}
        {stops.map((stop, index) => {
          const isEndpoint = index === 0 || index === stops.length - 1;
          const isSelected = stop.stopId === selectedStopId;
          return (
            <CircleMarker
              key={`${stop.stopId}-${stop.stopSequence}`}
              center={[stop.stopLat, stop.stopLon]}
              radius={isSelected ? 9 : isEndpoint ? 7.5 : 4.5}
              pathOptions={{
                color: '#FFFFFF',
                weight: 2,
                fillColor: isSelected
                  ? '#B91C1C'
                  : index === 0
                    ? '#15803D'
                    : index === stops.length - 1
                      ? '#1D4ED8'
                      : '#0F172A',
                fillOpacity: 1,
              }}
              eventHandlers={{
                click: () => onSelectStop?.(stop.stopId),
              }}
            >
              <Popup>
                <div className="text-xs min-w-[170px]">
                  <div className="font-mono text-[11px] text-slate-500">
                    Stop #{stop.stopSequence + 1} · {stop.stopId}
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {stop.stopName}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                    {stop.stopLat.toFixed(5)}, {stop.stopLon.toFixed(5)}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* Optional Live GPS buses operating on this route */}
        {liveVehicles.map((v) => (
          <Marker
            key={`route-bus-${v.id}`}
            position={[v.latitude, v.longitude]}
            icon={createBusDivIcon(false, true, v.bearing)}
          >
            <Popup>
              <div className="text-xs min-w-[180px] space-y-1">
                <div className="font-mono font-bold text-slate-900">
                  Live Bus {v.vehicleLabel}
                </div>
                {v.currentStatus && (
                  <div className="text-slate-600">
                    {v.currentStatus.replaceAll('_', ' ')}
                    {v.stopName ? ` · ${v.stopName}` : ''}
                  </div>
                )}
                <div className="font-mono text-[11px] text-slate-500">
                  {v.latitude.toFixed(5)}, {v.longitude.toFixed(5)}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

export function LiveBusMap({
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
}: {
  vehicles: VehiclePosition[];
  selectedVehicleId: string | null;
  onSelectVehicle: (vehicle: VehiclePosition) => void;
}) {
  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId]
  );

  // Use rich directional SVG markers when <= 180 vehicles are visible (e.g. filtered by route),
  // and hardware-accelerated Canvas CircleMarkers when showing full fleet (> 180 buses) for 60fps.
  const useDirectionalIcons = vehicles.length <= 180;

  return (
    <div className="h-[460px] lg:h-[560px] w-full rounded-xl overflow-hidden border border-slate-200">
      <MapContainer
        center={CHENNAI_CENTER}
        zoom={12}
        preferCanvas={!useDirectionalIcons}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {selectedVehicle && (
          <FocusPointHelper
            center={[selectedVehicle.latitude, selectedVehicle.longitude]}
            zoom={14}
          />
        )}

        {vehicles.map((v) => {
          const isSelected = v.id === selectedVehicleId;
          const onTrip = Boolean(v.tripId && v.routeId);
          const popupContent = (
            <Popup>
              <div className="text-xs min-w-[200px] space-y-1.5">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-1.5">
                  <span className="font-mono font-bold text-slate-900">
                    Bus {v.vehicleLabel}
                  </span>
                  {v.routeShortName ? (
                    <span className="font-mono font-semibold text-blue-700">
                      Route {v.routeShortName}
                    </span>
                  ) : (
                    <span className="text-slate-500">Unassigned trip</span>
                  )}
                </div>
                {v.routeLongName && (
                  <div className="text-slate-700 font-medium">
                    {v.routeLongName}
                  </div>
                )}
                {v.tripId && (
                  <div className="font-mono text-[11px] text-slate-500">
                    Trip: {v.tripId}
                  </div>
                )}
                {v.currentStatus && (
                  <div className="text-slate-600">
                    Status:{' '}
                    <span className="font-medium text-slate-900">
                      {v.currentStatus.replaceAll('_', ' ')}
                    </span>
                    {v.stopName
                      ? ` · ${v.stopName}`
                      : v.stopId
                        ? ` · Stop ${v.stopId}`
                        : ''}
                  </div>
                )}
                <div className="font-mono text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                  GPS: {v.latitude.toFixed(5)}, {v.longitude.toFixed(5)}
                  {v.bearing !== null ? ` · ${Math.round(v.bearing)}°` : ''}
                </div>
                {v.timestampIso && (
                  <div className="font-mono text-[11px] text-slate-500">
                    Fix: {new Date(v.timestampIso).toLocaleTimeString()}
                  </div>
                )}
              </div>
            </Popup>
          );

          if (useDirectionalIcons || isSelected) {
            return (
              <Marker
                key={v.id}
                position={[v.latitude, v.longitude]}
                icon={createBusDivIcon(isSelected, onTrip, v.bearing)}
                eventHandlers={{
                  click: () => onSelectVehicle(v),
                }}
              >
                {popupContent}
              </Marker>
            );
          }

          return (
            <CircleMarker
              key={v.id}
              center={[v.latitude, v.longitude]}
              radius={5.5}
              pathOptions={{
                color: '#FFFFFF',
                weight: 1.5,
                fillColor: onTrip ? '#1D4ED8' : '#64748B',
                fillOpacity: 0.9,
              }}
              eventHandlers={{
                click: () => onSelectVehicle(v),
              }}
            >
              {popupContent}
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
