import {
  ArrowRight,
  Bus,
  Clock,
  Globe,
  Loader2,
  MapPin,
  Maximize2,
  Radio,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RouteMap } from '../components/LeafletMaps.tsx';
import {
  fetchRouteDetail,
  fetchRouteTransitland,
  fetchVehicles,
  searchRoutes,
} from '../services/api.ts';
import type {
  RouteDetail,
  RouteSummary,
  TransitlandEnrichmentResponse,
  VehiclePosition,
} from '../types/transit.ts';

export function RoutesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const selectedRouteParam = searchParams.get('route');

  const [query, setQuery] = useState(initialQuery);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [totalRoutes, setTotalRoutes] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [routeDetail, setRouteDetail] = useState<RouteDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [activeDirIndex, setActiveDirIndex] = useState(0);
  const [highlightedStopId, setHighlightedStopId] = useState<string | null>(null);
  const [resetViewCounter, setResetViewCounter] = useState(0);

  // Live buses overlay on selected route preview
  const [showLiveBuses, setShowLiveBuses] = useState(false);
  const [liveVehicles, setLiveVehicles] = useState<VehiclePosition[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);

  // Transitland REST API v2 enrichment
  const [transitland, setTransitland] =
    useState<TransitlandEnrichmentResponse | null>(null);
  const [transitlandLoading, setTransitlandLoading] = useState(false);
  const [showTransitlandOverlay, setShowTransitlandOverlay] = useState(true);

  // Fetch route list whenever query changes (debounced)
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setListLoading(true);
      setListError(null);
      try {
        const res = await searchRoutes(
          { q: query.trim(), limit: 50 },
          controller.signal
        );
        setRoutes(res.routes);
        setTotalRoutes(res.total);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setListError(
          err instanceof Error ? err.message : 'Unable to load bus routes'
        );
      } finally {
        setListLoading(false);
      }
    }, 200);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  // Fetch route details & Transitland enrichment when selectedRouteParam changes
  useEffect(() => {
    if (!selectedRouteParam) {
      setRouteDetail(null);
      setDetailError(null);
      setTransitland(null);
      setLiveVehicles([]);
      return;
    }

    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);
    setActiveDirIndex(0);
    setHighlightedStopId(null);
    setResetViewCounter((c) => c + 1);

    fetchRouteDetail(selectedRouteParam, controller.signal)
      .then((res) => {
        setRouteDetail(res.route);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setDetailError(
          err instanceof Error ? err.message : 'Unable to fetch route details'
        );
        setRouteDetail(null);
      })
      .finally(() => {
        setDetailLoading(false);
      });

    setTransitlandLoading(true);
    fetchRouteTransitland(selectedRouteParam, controller.signal)
      .then((res) => {
        setTransitland(res);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setTransitland(null);
      })
      .finally(() => {
        setTransitlandLoading(false);
      });

    return () => controller.abort();
  }, [selectedRouteParam]);

  // Fetch live vehicles on selected route when "Show Live Buses" is enabled
  useEffect(() => {
    if (!showLiveBuses || !routeDetail) {
      setLiveVehicles([]);
      return;
    }

    const controller = new AbortController();
    const loadVehicles = () => {
      setLiveLoading(true);
      fetchVehicles(
        { routeId: routeDetail.routeShortName, limit: 200 },
        controller.signal
      )
        .then((res) => setLiveVehicles(res.vehicles))
        .catch(() => {
          // keep map usable even if live feed is unavailable
        })
        .finally(() => setLiveLoading(false));
    };

    loadVehicles();
    const timer = window.setInterval(loadVehicles, 20_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [routeDetail, showLiveBuses]);

  // Auto-select first route if none selected yet and routes loaded
  useEffect(() => {
    if (!selectedRouteParam && routes.length > 0 && !listLoading) {
      const next = new URLSearchParams(searchParams);
      next.set('route', routes[0].routeId);
      setSearchParams(next, { replace: true });
    }
  }, [listLoading, routes, searchParams, selectedRouteParam, setSearchParams]);

  const handleSelectRoute = (routeId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('route', routeId);
    if (query.trim()) next.set('q', query.trim());
    else next.delete('q');
    setSearchParams(next);
  };

  const activeDirection =
    routeDetail?.directions[activeDirIndex] ?? routeDetail?.directions[0] ?? null;

  const hasTransitlandPolylines = Boolean(
    transitland?.match?.polylines && transitland.match.polylines.length > 0
  );

  return (
    <div className="space-y-6">
      {/* Search Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex-1 max-w-2xl">
            <label
              htmlFor="route-search-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Search Chennai MTC Bus Routes
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="route-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by route number or corridor (e.g., 102, 21G, 570, Siruseri, Broadway)"
                className="w-full h-11 rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
            {listLoading
              ? 'Searching routes...'
              : `${totalRoutes.toLocaleString()} matching routes`}
          </div>
        </div>
      </section>

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Route List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Routes Directory
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Showing {routes.length}
            </span>
          </div>

          {listError ? (
            <div className="p-6 text-sm text-red-700">{listError}</div>
          ) : listLoading ? (
            <div className="p-5 space-y-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-lg bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : routes.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Bus className="h-8 w-8 text-slate-300 mx-auto" aria-hidden="true" />
              <div className="text-sm font-medium text-slate-900">
                No routes matched "{query}"
              </div>
              <p className="text-xs text-slate-500">
                Try a route number like 102, 21G, 570 or a terminal name.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[720px] overflow-y-auto">
              {routes.map((route) => {
                const isSelected = route.routeId === selectedRouteParam;
                return (
                  <button
                    key={route.routeId}
                    type="button"
                    onClick={() => handleSelectRoute(route.routeId)}
                    className={`w-full text-left px-5 py-4 transition-colors flex items-start gap-3.5 cursor-pointer ${
                      isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`font-mono text-sm font-bold px-2.5 py-1 rounded-md shrink-0 tabular-nums ${
                        isSelected
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-900 text-white'
                      }`}
                    >
                      {route.routeShortName}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {route.originStopName && route.destinationStopName
                          ? `${route.originStopName} → ${route.destinationStopName}`
                          : route.routeLongName}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 truncate">
                        {route.routeLongName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-1.5 tabular-nums">
                        {route.stopCount} stops · {route.tripCount} trips ·{' '}
                        {route.directionsCount} dir
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Route Details & Polyline Map Preview */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6">
          {detailLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <Loader2 className="h-6 w-6 text-blue-700 animate-spin" />
              <span>Loading route geometry, stops, and timetable...</span>
            </div>
          ) : detailError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {detailError}
            </div>
          ) : !routeDetail ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a bus route from the list to inspect its polyline map preview,
              stops, and scheduled departures.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Route Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-lg font-bold px-3 py-1 rounded-lg bg-slate-900 text-white tabular-nums">
                      {routeDetail.routeShortName}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">
                      Route ID: {routeDetail.routeId}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 mt-3">
                    {routeDetail.routeLongName}
                  </h2>
                  <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    {routeDetail.tripCount} scheduled trips ·{' '}
                    {routeDetail.directions.length} direction(s)
                    {activeDirection?.routeDistanceKm !== null &&
                    activeDirection?.routeDistanceKm !== undefined
                      ? ` · ${activeDirection.routeDistanceKm} km`
                      : ''}
                  </div>
                </div>

                <Link
                  to={`/live?route=${encodeURIComponent(routeDetail.routeShortName)}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Full Live Map</span>
                </Link>
              </div>

              {/* Direction Switcher */}
              {routeDetail.directions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {routeDetail.directions.map((dir, idx) => (
                    <button
                      key={dir.directionId}
                      type="button"
                      onClick={() => {
                        setActiveDirIndex(idx);
                        setHighlightedStopId(null);
                        setResetViewCounter((c) => c + 1);
                      }}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        activeDirIndex === idx
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Direction {dir.directionId} · {dir.stops.length} stops (
                      {dir.tripCount} trips)
                    </button>
                  ))}
                </div>
              )}

              {activeDirection ? (
                <>
                  {/* Interactive Leaflet Polyline Map Preview */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-slate-600 font-mono tabular-nums">
                        <span className="font-sans font-semibold text-slate-900">
                          Polyline Preview
                        </span>{' '}
                        ·{' '}
                        {activeDirection.shapeSource === 'gtfs_shape'
                          ? `GTFS shapes.txt (${activeDirection.shapePoints.length} pts)`
                          : `Stop sequence (${activeDirection.shapePoints.length} pts)`}
                        {activeDirection.routeDistanceKm !== null
                          ? ` · ${activeDirection.routeDistanceKm} km`
                          : ''}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowLiveBuses((v) => !v)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            showLiveBuses
                              ? 'bg-blue-700 border-blue-700 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Radio className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {showLiveBuses
                              ? liveLoading
                                ? 'Loading buses...'
                                : `Live Buses (${liveVehicles.length})`
                              : 'Overlay Live Buses'}
                          </span>
                        </button>

                        {hasTransitlandPolylines && (
                          <button
                            type="button"
                            onClick={() => setShowTransitlandOverlay((v) => !v)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              showTransitlandOverlay
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            <span>Transitland Overlay</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setHighlightedStopId(null);
                            setResetViewCounter((c) => c + 1);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Maximize2 className="h-3 w-3" aria-hidden="true" />
                          <span>Fit Route</span>
                        </button>
                      </div>
                    </div>

                    <RouteMap
                      stops={activeDirection.stops}
                      shapePoints={activeDirection.shapePoints}
                      transitlandPolylines={transitland?.match?.polylines}
                      showTransitlandOverlay={showTransitlandOverlay}
                      liveVehicles={showLiveBuses ? liveVehicles : []}
                      selectedStopId={highlightedStopId}
                      resetViewCounter={resetViewCounter}
                      onSelectStop={(stopId) => setHighlightedStopId(stopId)}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        Blue line: Route path · Green dot: Origin · Blue dot:
                        Terminal · Red dot: Selected stop
                      </span>
                      {activeDirection.shapeId && (
                        <span className="font-mono">
                          Shape: {activeDirection.shapeId}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Transitland API v2 Route Metadata */}
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Transitland REST API v2 Verification</span>
                      </span>
                      {transitlandLoading ? (
                        <span className="text-slate-500 font-mono">Checking...</span>
                      ) : transitland?.configured ? (
                        transitland.match ? (
                          <span className="font-mono text-emerald-700 font-semibold">
                            Matched · {transitland.match.onestopId}
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            No Transitland match for route {routeDetail.routeShortName}
                          </span>
                        )
                      ) : (
                        <span className="text-amber-700 font-medium">
                          API key not configured
                        </span>
                      )}
                    </div>

                    {transitland?.configured && transitland.match ? (
                      <div className="text-slate-600 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
                        <span>
                          Agency: {transitland.match.agencyName ?? 'MTC Chennai'}
                        </span>
                        {transitland.match.feedOnestopId && (
                          <span>Feed: {transitland.match.feedOnestopId}</span>
                        )}
                        <span>
                          Geometry segments: {transitland.match.polylines.length}
                        </span>
                      </div>
                    ) : transitland?.error ? (
                      <div className="text-slate-600">
                        {transitland.error} Map preview uses official MTC GTFS{' '}
                        <span className="font-mono">shapes.txt</span> geometry.
                      </div>
                    ) : null}
                  </div>

                  {/* Stops & Sample Departures */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2">
                    <div className="md:col-span-7 space-y-3">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Ordered Bus Stops ({activeDirection.stops.length})
                      </h3>
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-96 overflow-y-auto">
                        {activeDirection.stops.map((stop, idx) => (
                          <div
                            key={`${stop.stopId}-${stop.stopSequence}`}
                            className={`px-4 py-2.5 flex items-center justify-between gap-3 text-sm ${
                              highlightedStopId === stop.stopId
                                ? 'bg-blue-50/80'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setHighlightedStopId(stop.stopId)}
                              className="min-w-0 flex-1 text-left flex items-center gap-3 cursor-pointer"
                            >
                              <span className="font-mono text-xs text-slate-400 w-6 shrink-0 tabular-nums">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate">
                                  {stop.stopName}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  {stop.stopId}
                                </div>
                              </div>
                            </button>
                            <Link
                              to={`/stops?stopId=${encodeURIComponent(stop.stopId)}`}
                              title="Inspect stop timetable"
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                            >
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              <span>Stop</span>
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="md:col-span-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-semibold text-slate-900">
                          Scheduled Departures
                        </h3>
                        <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </div>
                      <p className="text-xs text-slate-500">
                        Origin departure times from{' '}
                        <span className="font-medium text-slate-700">
                          {activeDirection.stops[0]?.stopName ?? 'first stop'}
                        </span>
                      </p>
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-96 overflow-y-auto">
                        {activeDirection.sampleDepartures.map((dep) => (
                          <div
                            key={dep.tripId}
                            className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {dep.departureDisplay}
                            </span>
                            <span className="text-slate-500 font-mono truncate">
                              {dep.serviceTier || 'REGULAR'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-8 text-sm text-slate-500">
                  No trip stop sequences found for this route in GTFS.
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
