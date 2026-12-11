import { Bus, Clock, Loader2, MapPin, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StopMap } from '../components/LeafletMaps.tsx';
import {
  fetchStopDetail,
  fetchStopTimes,
  searchStops,
} from '../services/api.ts';
import type {
  RouteSummary,
  StopDeparture,
  StopSummary,
} from '../types/transit.ts';

function getTodayChennaiIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function StopsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const selectedStopParam = searchParams.get('stopId');

  const [query, setQuery] = useState(initialQuery);
  const [stops, setStops] = useState<StopSummary[]>([]);
  const [totalStops, setTotalStops] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [stopDetail, setStopDetail] = useState<{
    stop: StopSummary;
    routes: RouteSummary[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [scheduleDate, setScheduleDate] = useState<string>(getTodayChennaiIso);
  const [routeFilter, setRouteFilter] = useState<string>('');
  const [upcomingOnly, setUpcomingOnly] = useState<boolean>(true);
  const [departures, setDepartures] = useState<StopDeparture[]>([]);
  const [totalDepartures, setTotalDepartures] = useState(0);
  const [timesLoading, setTimesLoading] = useState(false);
  const [timesError, setTimesError] = useState<string | null>(null);

  // Search stops
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setListLoading(true);
      setListError(null);
      try {
        const res = await searchStops(
          { q: query.trim(), limit: 50 },
          controller.signal
        );
        setStops(res.stops);
        setTotalStops(res.total);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setListError(
          err instanceof Error ? err.message : 'Unable to search bus stops'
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

  // Auto-select first stop
  useEffect(() => {
    if (!selectedStopParam && stops.length > 0 && !listLoading) {
      const next = new URLSearchParams(searchParams);
      next.set('stopId', stops[0].stopId);
      setSearchParams(next, { replace: true });
    }
  }, [listLoading, searchParams, selectedStopParam, setSearchParams, stops]);

  // Load stop details + serving routes
  useEffect(() => {
    if (!selectedStopParam) {
      setStopDetail(null);
      return;
    }
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);
    setRouteFilter('');

    fetchStopDetail(selectedStopParam, controller.signal)
      .then((res) => {
        setStopDetail({ stop: res.stop, routes: res.routes });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setDetailError(
          err instanceof Error ? err.message : 'Unable to fetch stop details'
        );
        setStopDetail(null);
      })
      .finally(() => setDetailLoading(false));

    return () => controller.abort();
  }, [selectedStopParam]);

  // Load scheduled stop_times
  useEffect(() => {
    if (!selectedStopParam) {
      setDepartures([]);
      return;
    }
    const controller = new AbortController();
    setTimesLoading(true);
    setTimesError(null);

    fetchStopTimes(
      selectedStopParam,
      {
        date: scheduleDate,
        routeId: routeFilter || undefined,
        upcoming: upcomingOnly,
        limit: 100,
      },
      controller.signal
    )
      .then((res) => {
        setDepartures(res.departures);
        setTotalDepartures(res.totalMatching);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setTimesError(
          err instanceof Error ? err.message : 'Unable to fetch stop timetable'
        );
      })
      .finally(() => setTimesLoading(false));

    return () => controller.abort();
  }, [routeFilter, scheduleDate, selectedStopParam, upcomingOnly]);

  const handleSelectStop = (stopId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('stopId', stopId);
    setSearchParams(next);
  };

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex-1 max-w-2xl">
            <label
              htmlFor="stop-search-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Search Chennai MTC Bus Stops
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="stop-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by stop name or GTFS stop ID (e.g., Siruseri, Guindy, Adyar, S00001)"
                className="w-full h-11 rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
            {listLoading
              ? 'Searching stops...'
              : `${totalStops.toLocaleString()} matching stops`}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Stop List */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Bus Stops
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Top {stops.length}
            </span>
          </div>

          {listError ? (
            <div className="p-5 text-sm text-red-700">{listError}</div>
          ) : listLoading ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 7 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-14 rounded-lg bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : stops.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <MapPin
                className="h-8 w-8 text-slate-300 mx-auto"
                aria-hidden="true"
              />
              <div className="text-sm font-medium text-slate-900">
                No stops found for "{query}"
              </div>
              <p className="text-xs text-slate-500">
                Try another locality or GTFS stop code.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {stops.map((stop) => {
                const isSelected = stop.stopId === selectedStopParam;
                return (
                  <button
                    key={stop.stopId}
                    type="button"
                    onClick={() => handleSelectStop(stop.stopId)}
                    className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {stop.stopName}
                      </span>
                      <span className="font-mono text-xs text-blue-700 font-semibold shrink-0 tabular-nums">
                        {stop.routesCount} rts
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-1 tabular-nums">
                      {stop.stopId} · {stop.stopLat.toFixed(4)},{' '}
                      {stop.stopLon.toFixed(4)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Stop Detail & Timetable */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6">
          {detailLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <Loader2 className="h-6 w-6 text-blue-700 animate-spin" />
              <span>Loading stop coordinates and serving routes...</span>
            </div>
          ) : detailError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {detailError}
            </div>
          ) : !stopDetail ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a bus stop to view its coordinates, serving routes, and
              scheduled departures.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Stop Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                  <div className="font-mono text-xs text-slate-500">
                    Stop ID: {stopDetail.stop.stopId} ·{' '}
                    {stopDetail.stop.stopLat.toFixed(6)},{' '}
                    {stopDetail.stop.stopLon.toFixed(6)}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
                    {stopDetail.stop.stopName}
                  </h2>
                </div>
                <Link
                  to={`/journey?from=${encodeURIComponent(stopDetail.stop.stopId)}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Plan Journey From Here</span>
                </Link>
              </div>

              {/* Map Location */}
              <StopMap
                lat={stopDetail.stop.stopLat}
                lon={stopDetail.stop.stopLon}
                stopName={stopDetail.stop.stopName}
                stopId={stopDetail.stop.stopId}
              />

              {/* Serving Routes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Routes Serving This Stop ({stopDetail.routes.length})
                  </h3>
                  <span className="text-xs text-slate-500">
                    Click a route to inspect full path
                  </span>
                </div>
                {stopDetail.routes.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No active routes mapped to this stop in the current GTFS feed.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {stopDetail.routes.map((route) => (
                      <Link
                        key={route.routeId}
                        to={`/routes?route=${encodeURIComponent(route.routeId)}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-blue-700 hover:bg-blue-50 text-xs font-mono font-semibold text-slate-800 transition-colors"
                      >
                        <Bus className="h-3 w-3 text-blue-700" aria-hidden="true" />
                        <span>{route.routeShortName}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Scheduled Departures */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <Clock className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span>Scheduled Departures (GTFS Timetable)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {totalDepartures.toLocaleString()} departures found for{' '}
                      {scheduleDate}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      aria-label="Schedule date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-mono text-slate-900"
                    />
                    <select
                      aria-label="Filter departures by route"
                      value={routeFilter}
                      onChange={(e) => setRouteFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 bg-white"
                    >
                      <option value="">All routes</option>
                      {stopDetail.routes.map((r) => (
                        <option key={r.routeId} value={r.routeId}>
                          Route {r.routeShortName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setUpcomingOnly((v) => !v)}
                      className={`h-9 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        upcomingOnly
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {upcomingOnly ? 'Upcoming Only' : 'Full Day'}
                    </button>
                  </div>
                </div>

                {timesError ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    {timesError}
                  </div>
                ) : timesLoading ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                    <span>Loading scheduled stop times...</span>
                  </div>
                ) : departures.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                    No matching scheduled departures for the selected date/time
                    filter. Try switching to "Full Day".
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto max-h-80 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-slate-600">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Route</th>
                            <th className="py-2.5 px-4 font-semibold">Destination / Headsign</th>
                            <th className="py-2.5 px-4 font-semibold">Tier</th>
                            <th className="py-2.5 px-4 font-semibold text-right">
                              Scheduled Time
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {departures.map((dep) => (
                            <tr key={dep.tripId} className="hover:bg-slate-50">
                              <td className="py-2.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                                <Link
                                  to={`/routes?route=${encodeURIComponent(dep.routeId)}`}
                                  className="text-blue-700 hover:underline"
                                >
                                  {dep.routeShortName}
                                </Link>
                              </td>
                              <td className="py-2.5 px-4 text-slate-700 max-w-xs truncate">
                                {dep.tripHeadsign || dep.routeLongName}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                                {dep.serviceTier || 'REGULAR'}
                              </td>
                              <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 text-right whitespace-nowrap tabular-nums">
                                {dep.departureDisplay}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
