import {
  AlertTriangle,
  Bus,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FreshnessIndicator } from '../components/FreshnessIndicator.tsx';
import { LiveBusMap } from '../components/LeafletMaps.tsx';
import { useLiveVehicles } from '../hooks/useLiveVehicles.ts';
import type { VehiclePosition } from '../types/transit.ts';

export function LiveTrackingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRoute = searchParams.get('route') ?? '';

  const [routeFilter, setRouteFilter] = useState(initialRoute);
  const [searchQuery, setSearchQuery] = useState('');
  const [onTripOnly, setOnTripOnly] = useState(true);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  useEffect(() => {
    const paramRoute = searchParams.get('route') ?? '';
    setRouteFilter(paramRoute);
  }, [searchParams]);

  const {
    data,
    loading,
    refreshing,
    error,
    secondsToNextPoll,
    refreshNow,
  } = useLiveVehicles({
    routeId: routeFilter.trim(),
    q: searchQuery.trim(),
    onTripOnly,
    limit: 1500,
  });

  const vehicles = data?.vehicles ?? [];
  const freshness = data?.freshness;

  const handleRouteFilterChange = (value: string) => {
    setRouteFilter(value);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('route', value.trim());
    else next.delete('route');
    setSearchParams(next, { replace: true });
  };

  const handleSelectVehicle = (v: VehiclePosition) => {
    setSelectedVehicleId(v.id);
  };

  return (
    <div className="space-y-6">
      {/* Live Feed Status & Controls Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Chennai MTC Live Bus Map
              </h2>
              <FreshnessIndicator
                freshness={freshness}
                ageSeconds={data?.feedAgeSeconds}
              />
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              {data?.feedTimestampIso
                ? `Feed updated: ${new Date(data.feedTimestampIso).toLocaleTimeString()} · `
                : ''}
              Next auto-refresh in {secondsToNextPoll}s ·{' '}
              {data
                ? `${data.returnedCount.toLocaleString()} of ${data.totalMatched.toLocaleString()} matching buses shown`
                : 'Connecting to feed...'}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={refreshNow}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Updating...' : 'Refresh Now'}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="live-search"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Search Bus ID, Route, or Stop
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="live-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g., K1311, 512S, Tambaram"
                className="w-full h-10 rounded-lg border border-slate-300 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="live-route-filter"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Filter by Exact Route Number
            </label>
            <div className="relative">
              <Filter
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="live-route-filter"
                type="text"
                value={routeFilter}
                onChange={(e) => handleRouteFilterChange(e.target.value)}
                placeholder="e.g., 102, 21G, 570 (leave blank for all)"
                className="w-full h-10 rounded-lg border border-slate-300 pl-9 pr-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>
          </div>

          <div className="lg:col-span-3 flex items-center justify-between sm:justify-end gap-3 h-10">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onTripOnly}
                onChange={(e) => setOnTripOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
              />
              <span>Active trip buses only</span>
            </label>
          </div>
        </div>

        {/* Feed Freshness / Error Alerts */}
        {freshness === 'UNAVAILABLE' || error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-start gap-2.5"
          >
            <WifiOff className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Real-time feed is currently unavailable
              </div>
              <div className="mt-0.5 text-red-700">
                {error ||
                  'Upstream Reclaim Chennai vehicle_positions feed could not be reached. No simulated bus coordinates are displayed.'}
              </div>
            </div>
          </div>
        ) : freshness === 'STALE' ? (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Real-time GPS feed is stale
              </div>
              <div className="mt-0.5">
                Last upstream vehicle update was more than 2 minutes ago. Displayed
                markers reflect the latest received upstream snapshot.
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Map + Live Vehicle Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs relative">
          {loading && !data ? (
            <div className="h-[460px] lg:h-[560px] flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <Loader2 className="h-6 w-6 text-blue-700 animate-spin" />
              <span>Fetching live Chennai bus GPS positions...</span>
            </div>
          ) : (
            <LiveBusMap
              vehicles={vehicles}
              selectedVehicleId={selectedVehicleId}
              onSelectVehicle={handleSelectVehicle}
            />
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
            <span>
              Blue markers: On scheduled trip · Slate markers: Unassigned GPS fix ·
              Red: Selected bus
            </span>
            {data && data.invalidCoordinatesFiltered > 0 && (
              <span className="font-mono">
                {data.invalidCoordinatesFiltered} invalid GPS fixes filtered
              </span>
            )}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Active Vehicles
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {vehicles.length.toLocaleString()}
            </span>
          </div>

          {loading && !data ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-lg bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : vehicles.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Bus className="h-8 w-8 text-slate-300 mx-auto" aria-hidden="true" />
              <div className="text-sm font-medium text-slate-900">
                No matching live buses
              </div>
              <p className="text-xs text-slate-500">
                {routeFilter
                  ? `No active vehicles found on route "${routeFilter}". Try clearing the route filter.`
                  : 'No vehicles matched your current filter or feed is empty.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {vehicles.slice(0, 120).map((v) => {
                const isSelected = v.id === selectedVehicleId;
                return (
                  <div
                    key={v.id}
                    className={`px-4 py-3 transition-colors ${
                      isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectVehicle(v)}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          Bus {v.vehicleLabel}
                        </span>
                        {v.routeShortName ? (
                          <span className="font-mono text-xs font-semibold text-blue-700">
                            Route {v.routeShortName}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            No trip ID
                          </span>
                        )}
                      </div>
                      {v.routeLongName && (
                        <div className="text-xs text-slate-600 truncate mt-0.5">
                          {v.routeLongName}
                        </div>
                      )}
                      <div className="font-mono text-[11px] text-slate-500 mt-1 flex items-center justify-between gap-2 tabular-nums">
                        <span>
                          {v.currentStatus
                            ? v.currentStatus.replaceAll('_', ' ')
                            : 'REPORTING'}
                        </span>
                        <span>
                          {v.latitude.toFixed(4)}, {v.longitude.toFixed(4)}
                        </span>
                      </div>
                    </button>
                    {v.routeId && (
                      <div className="mt-1.5">
                        <Link
                          to={`/routes?route=${encodeURIComponent(v.routeId)}`}
                          className="text-[11px] font-medium text-blue-700 hover:underline"
                        >
                          Inspect route stops →
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
              {vehicles.length > 120 && (
                <div className="px-4 py-3 text-center text-xs text-slate-500 bg-slate-50">
                  Showing first 120 vehicles in list. Filter by route to narrow
                  results.
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
