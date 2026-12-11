import {
  ArrowRight,
  Bus,
  Compass,
  Database,
  MapPin,
  Radio,
  Search,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FreshnessIndicator } from '../components/FreshnessIndicator.tsx';
import { StopAutocomplete } from '../components/StopAutocomplete.tsx';
import type { StopSummary, TransportStatusResponse } from '../types/transit.ts';

function getTodayChennaiIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function DashboardPage({
  status,
  statusLoading,
}: {
  status: TransportStatusResponse | null;
  statusLoading: boolean;
}) {
  const navigate = useNavigate();
  const [fromStop, setFromStop] = useState<StopSummary | null>(null);
  const [toStop, setToStop] = useState<StopSummary | null>(null);
  const [date, setDate] = useState<string>(getTodayChennaiIso);
  const [formError, setFormError] = useState<string | null>(null);

  const handleQuickJourney = (e: FormEvent) => {
    e.preventDefault();
    if (!fromStop || !toStop) {
      setFormError('Select both an origin and destination bus stop from the suggestions.');
      return;
    }
    if (fromStop.stopId === toStop.stopId) {
      setFormError('Origin and destination stops must be different.');
      return;
    }
    setFormError(null);
    const qs = new URLSearchParams({
      from: fromStop.stopId,
      to: toStop.stopId,
      date,
    });
    navigate(`/journey?${qs.toString()}`);
  };

  const rt = status?.realtime;
  const gtfsStats = status?.gtfsStatic.stats;

  return (
    <div className="space-y-8">
      {/* Welcome & Quick Journey Search Hero */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-slate-900 text-white">
            <div className="space-y-4">
              <div className="text-xs font-medium text-blue-300">
                Chennai Metropolitan Transport Corporation · GTFS &amp; Live GPS
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance leading-tight">
                Real schedules and live bus telemetry across Chennai.
              </h2>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                Search official MTC bus routes, inspect stop departure timetables,
                plan direct journeys from published calendars, and track active
                vehicles on the live GPS feed.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-6">
              <div>
                <div className="text-xs text-slate-400">Active GPS Buses</div>
                <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                  {rt ? rt.vehiclesCount.toLocaleString() : statusLoading ? '...' : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Matched On-Trip</div>
                <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                  {rt ? rt.onTripCount.toLocaleString() : statusLoading ? '...' : '—'}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-xs text-slate-400">Newest GPS Fix</div>
                <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
                  {rt && rt.newestFixAgeSeconds !== null
                    ? `${rt.newestFixAgeSeconds}s ago`
                    : statusLoading
                      ? '...'
                      : '—'}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 sm:p-8 bg-white">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Quick Journey Search
              </h3>
              <span className="text-xs text-slate-500">Timetable lookup</span>
            </div>

            <form onSubmit={handleQuickJourney} className="space-y-4">
              <StopAutocomplete
                id="dash-from-stop"
                label="From Bus Stop"
                placeholder="Search origin stop (e.g., Tambaram, Adyar, Guindy)"
                selectedStop={fromStop}
                onSelect={(s) => {
                  setFromStop(s);
                  setFormError(null);
                }}
              />

              <StopAutocomplete
                id="dash-to-stop"
                label="To Bus Stop"
                placeholder="Search destination stop (e.g., Broadway, Siruseri)"
                selectedStop={toStop}
                onSelect={(s) => {
                  setToStop(s);
                  setFormError(null);
                }}
              />

              <div>
                <label
                  htmlFor="dash-journey-date"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Travel Date
                </label>
                <input
                  id="dash-journey-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {formError}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Search Journey</span>
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Live Feed Status & GTFS Dataset Metrics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Live Transport Feed Status
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reclaim Chennai GTFS-Realtime · Polled every 20s
                </p>
              </div>
              <FreshnessIndicator
                freshness={rt?.freshness}
                ageSeconds={rt?.feedAgeSeconds}
              />
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Tracked Vehicles</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                  {rt ? rt.vehiclesCount.toLocaleString() : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Active Trip Updates</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                  {rt ? rt.tripUpdatesCount.toLocaleString() : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Stop Time Predictions</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                  {rt ? rt.stopTimeUpdatesCount.toLocaleString() : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Last Feed Timestamp</dt>
                <dd className="font-mono text-xs text-slate-700 tabular-nums">
                  {rt?.feedTimestampIso
                    ? new Date(rt.feedTimestampIso).toLocaleTimeString()
                    : '—'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="font-mono text-[11px] text-slate-500 truncate max-w-[230px]">
              {rt?.staticFeedVersion ?? 'Awaiting feed version'}
            </span>
            <Link
              to="/live"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              <span>Open Live Map</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  GTFS Static Dataset Coverage
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {gtfsStats?.agencyName ??
                    'Metropolitan Transport Corporation (Chennai)'}
                </p>
              </div>
              <Database className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            </div>

            {!status?.gtfsStatic.loaded ? (
              <div className="py-10 text-sm text-slate-500">
                {status?.gtfsStatic.lastError
                  ? `GTFS load error: ${status.gtfsStatic.lastError}`
                  : 'Downloading and indexing official MTC GTFS dataset...'}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mt-5">
                <div>
                  <div className="text-xs text-slate-500">Bus Routes</div>
                  <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {gtfsStats?.routes.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">routes.txt</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Bus Stops</div>
                  <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {gtfsStats?.stops.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">stops.txt</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Scheduled Trips</div>
                  <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {gtfsStats?.trips.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">trips.txt</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Stop Times</div>
                  <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {gtfsStats?.stopTimes.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">stop_times.txt</div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Indexed from{' '}
              <span className="font-mono text-slate-700">mtc.zip</span>
            </span>
            {gtfsStats?.feedVersion && (
              <span className="font-mono text-[11px] text-slate-500">
                Version: {gtfsStats.feedVersion}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Quick Access Modules */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Explore Transport Tools
          </h3>
          <span className="text-xs text-slate-500">4 core modules</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            to="/routes"
            className="group bg-white border border-slate-200 hover:border-blue-700 rounded-xl p-5 shadow-xs transition-colors flex flex-col justify-between"
          >
            <div>
              <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-4">
                <Bus className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                Bus Routes
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Search MTC route numbers, inspect full stop sequences, and view
                scheduled departure times.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
              <span>Explore routes</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/stops"
            className="group bg-white border border-slate-200 hover:border-blue-700 rounded-xl p-5 shadow-xs transition-colors flex flex-col justify-between"
          >
            <div>
              <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-4">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                Bus Stops
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Look up stops by name or ID, check serving routes, map
                coordinates, and daily timetables.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
              <span>Browse stops</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/live"
            className="group bg-white border border-slate-200 hover:border-blue-700 rounded-xl p-5 shadow-xs transition-colors flex flex-col justify-between"
          >
            <div>
              <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-4">
                <Radio className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                Live Tracking
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Track active MTC buses on an interactive Chennai map refreshed
                every 20 seconds.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
              <span>Track vehicles</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/journey"
            className="group bg-white border border-slate-200 hover:border-blue-700 rounded-xl p-5 shadow-xs transition-colors flex flex-col justify-between"
          >
            <div>
              <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-4">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                Journey Planner
              </h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Find direct scheduled trips between any two stops using active
                service calendars.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
              <span>Plan a journey</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
