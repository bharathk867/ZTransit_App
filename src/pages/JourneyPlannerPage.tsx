import {
  ArrowLeftRight,
  ArrowRight,
  Bus,
  Clock,
  Info,
  Loader2,
  MapPin,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StopAutocomplete } from '../components/StopAutocomplete.tsx';
import { fetchStopDetail, searchJourneys } from '../services/api.ts';
import type { JourneySearchResponse, StopSummary } from '../types/transit.ts';

function getTodayChennaiIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function JourneyPlannerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramFrom = searchParams.get('from');
  const paramTo = searchParams.get('to');
  const paramDate = searchParams.get('date') || getTodayChennaiIso();

  const [fromStop, setFromStop] = useState<StopSummary | null>(null);
  const [toStop, setToStop] = useState<StopSummary | null>(null);
  const [date, setDate] = useState<string>(paramDate);
  const [afterTime, setAfterTime] = useState<string>('');

  const [result, setResult] = useState<JourneySearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const executeSearch = useCallback(
    async (fromId: string, toId: string, travelDate: string, timeAfter: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await searchJourneys({
          from: fromId,
          to: toId,
          date: travelDate,
          afterTime: timeAfter || undefined,
          limit: 60,
        });
        setResult(res);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to plan journey'
        );
        setResult(null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Hydrate stops from URL query parameters (e.g. coming from Home Dashboard)
  useEffect(() => {
    let cancelled = false;
    async function hydrateFromParams() {
      if (paramFrom) {
        try {
          const detail = await fetchStopDetail(paramFrom);
          if (!cancelled) setFromStop(detail.stop);
        } catch {
          // ignore invalid URL param
        }
      }
      if (paramTo) {
        try {
          const detail = await fetchStopDetail(paramTo);
          if (!cancelled) setToStop(detail.stop);
        } catch {
          // ignore invalid URL param
        }
      }
      if (paramFrom && paramTo && paramFrom !== paramTo) {
        await executeSearch(paramFrom, paramTo, paramDate, '');
      }
    }
    void hydrateFromParams();
    return () => {
      cancelled = true;
    };
  }, [executeSearch, paramDate, paramFrom, paramTo]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fromStop || !toStop) {
      setError('Please select both an origin and destination stop from the suggestions.');
      return;
    }
    if (fromStop.stopId === toStop.stopId) {
      setError('Origin and destination stops must be different.');
      return;
    }
    const next = new URLSearchParams({
      from: fromStop.stopId,
      to: toStop.stopId,
      date,
    });
    setSearchParams(next, { replace: true });
    void executeSearch(fromStop.stopId, toStop.stopId, date, afterTime);
  };

  const handleSwap = () => {
    const prevFrom = fromStop;
    const prevTo = toStop;
    setFromStop(prevTo);
    setToStop(prevFrom);
  };

  return (
    <div className="space-y-6">
      {/* Search Form Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Timetable Journey Planner
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Finds direct MTC bus trips serving your boarding and destination stops
              in order.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            GTFS Static Schedules
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-4">
              <StopAutocomplete
                id="jp-from"
                label="From Bus Stop"
                placeholder="Search origin stop (e.g., Island Ground)"
                selectedStop={fromStop}
                onSelect={(s) => {
                  setFromStop(s);
                  setError(null);
                }}
              />
            </div>

            <div className="lg:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={handleSwap}
                title="Swap origin and destination"
                aria-label="Swap origin and destination stops"
                className="h-11 w-11 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="lg:col-span-4">
              <StopAutocomplete
                id="jp-to"
                label="To Bus Stop"
                placeholder="Search destination stop (e.g., Kelambakkam)"
                selectedStop={toStop}
                onSelect={(s) => {
                  setToStop(s);
                  setError(null);
                }}
              />
            </div>

            <div className="lg:col-span-3 grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="jp-date"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Date
                </label>
                <input
                  id="jp-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>

              <div>
                <label
                  htmlFor="jp-time"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  After (Optional)
                </label>
                <input
                  id="jp-time"
                  type="time"
                  value={afterTime}
                  onChange={(e) => setAfterTime(e.target.value)}
                  className="w-full h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-start gap-2 text-xs text-slate-600">
              <Info className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Timetable-based information derived from official GTFS{' '}
                <span className="font-mono">stop_times.txt</span> and{' '}
                <span className="font-mono">calendar.txt</span>, not live traffic
                predictions.
              </span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-11 px-6 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Search Journey</span>
            </button>
          </div>
        </form>
      </section>

      {/* Journey Results */}
      {loading ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs">
          <Loader2 className="h-7 w-7 text-blue-700 animate-spin mx-auto mb-3" />
          <div className="text-sm font-medium text-slate-900">
            Scanning GTFS trips and service calendars...
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Checking scheduled stop sequences for {date}
          </p>
        </section>
      ) : result ? (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                {result.fromStop.stopName} → {result.toStop.stopName}
              </h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                {result.date} · {result.totalMatching.toLocaleString()} matching direct
                scheduled trips
                {result.usedSameNamePlatforms
                  ? ' · Matched nearby platforms sharing stop name'
                  : ''}
              </p>
            </div>
            <span className="text-xs text-slate-500">
              Showing up to {result.journeys.length} departures
            </span>
          </div>

          {result.journeys.length === 0 ? (
            <div className="p-10 text-center space-y-2.5 max-w-lg mx-auto">
              <Bus className="h-9 w-9 text-slate-300 mx-auto" aria-hidden="true" />
              <div className="text-base font-semibold text-slate-900">
                No direct scheduled bus journey found
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                No single MTC trip in the active GTFS timetable for {result.date}{' '}
                serves <span className="font-medium">{result.fromStop.stopName}</span>{' '}
                followed by{' '}
                <span className="font-medium">{result.toStop.stopName}</span>. Try
                reversing the direction, clearing the "After" time filter, or checking
                a major transit hub in Bus Stop Explorer.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {result.journeys.map((j) => (
                <div
                  key={j.tripId}
                  className="p-5 sm:px-6 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <Link
                      to={`/routes?route=${encodeURIComponent(j.routeId)}`}
                      className="font-mono text-sm font-bold px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-blue-700 transition-colors shrink-0 tabular-nums"
                    >
                      {j.routeShortName}
                    </Link>

                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {j.tripHeadsign || j.routeLongName}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          <span>
                            Board {j.boardingStop.stopName}{' '}
                            <span className="font-mono text-slate-400">
                              ({j.boardingStop.stopId})
                            </span>
                          </span>
                        </span>
                        <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        <span>
                          Alight {j.alightingStop.stopName}{' '}
                          <span className="font-mono text-slate-400">
                            ({j.alightingStop.stopId})
                          </span>
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Trip {j.tripId} · {j.intermediateStopsCount} intermediate
                        stops
                        {j.serviceTier ? ` · ${j.serviceTier}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-6 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
                    <div className="text-left md:text-right">
                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {j.boardingStop.departureDisplay} →{' '}
                        {j.alightingStop.arrivalDisplay}
                      </div>
                      <div className="text-xs text-slate-500 font-mono flex items-center md:justify-end gap-1 mt-0.5 tabular-nums">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>{j.durationMinutes} min scheduled</span>
                      </div>
                    </div>

                    <Link
                      to={`/live?route=${encodeURIComponent(j.routeShortName)}`}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-blue-700 hover:text-blue-700 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
                    >
                      Track Route
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 shadow-xs">
          Select an origin bus stop, destination bus stop, and travel date above to
          query matching MTC scheduled trips.
        </section>
      )}
    </div>
  );
}
