import { Database, ExternalLink, Layers, Radio, ShieldCheck } from 'lucide-react';

const DATA_SOURCES = [
  {
    name: 'Chennai MTC GTFS Static Archive',
    url: 'https://maps.reclaim.city/gtfs/mtc.zip',
    purpose:
      'Routes, bus stops, coordinates, trips, scheduled stop times, and active service calendars.',
  },
  {
    name: 'Reclaim Chennai Live Vehicle Positions',
    url: 'https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json',
    purpose:
      'Real-time GTFS-Realtime JSON feed with bus GPS coordinates, bearing, timestamps, and trip assignments.',
  },
  {
    name: 'Reclaim Chennai Live Trip Updates',
    url: 'https://maps.reclaim.city/mapsv2/rt/trip_updates.json',
    purpose:
      'Real-time arrival estimates and stop sequence updates for active trips.',
  },
  {
    name: 'Reclaim Chennai Feed Status',
    url: 'https://maps.reclaim.city/mapsv2/rt/status.json',
    purpose:
      'Feed health, vehicle counts, newest GPS fix age, and static feed version metadata.',
  },
  {
    name: 'India GTFS Data Documentation',
    url: 'https://github.com/reclaimchennai/India_GTFS',
    purpose: 'Community documentation for Chennai MTC GTFS and GTFS-RT feeds.',
  },
  {
    name: 'GTFS Specification Overview',
    url: 'https://gtfs.org/documentation/overview/',
    purpose: 'General Transit Feed Specification standard.',
  },
];

export function AboutPage() {
  return (
    <div className="space-y-6 max-w-5xl">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900">
          About ZTransit – Public Transport Assistant
        </h2>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          ZTransit is a full-stack public transit assistant built for Chennai
          Metropolitan Transport Corporation (MTC) passengers. Every route, bus
          stop, departure timetable, journey plan, and live vehicle marker is
          served directly from genuine GTFS static schedules and Reclaim Chennai
          GTFS-Realtime feeds processed by the Express backend.
        </p>
      </section>

      {/* Static vs Real-Time */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900">
            <Database className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold">
              Static GTFS Schedule Data
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            The static GTFS ZIP archive (<span className="font-mono">mtc.zip</span>)
            contains published routes (<span className="font-mono">routes.txt</span>),
            physical bus stops and coordinates (<span className="font-mono">stops.txt</span>),
            trips (<span className="font-mono">trips.txt</span>), scheduled arrival/departure
            times (<span className="font-mono">stop_times.txt</span>), and service
            calendars (<span className="font-mono">calendar.txt</span>). It powers
            Bus Route Explorer, Bus Stop Explorer, and the timetable-based Journey
            Planner.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5 text-slate-900">
            <Radio className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold">
              Real-Time GTFS-RT Telemetry
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Live GPS positions, vehicle identifiers, route/trip matches, and feed
            health metrics are fetched on the backend from Reclaim Chennai's public
            GTFS-Realtime JSON endpoints. The Live Bus Tracking view polls the
            backend every 20 seconds and inspects feed timestamps to report LIVE,
            STALE, or UNAVAILABLE status accurately.
          </p>
        </div>
      </section>

      {/* Data Freshness & Limitations */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold text-slate-900">
            Data Freshness &amp; Operational Limitations
          </h3>
        </div>
        <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 list-disc pl-5 leading-relaxed">
          <li>
            <strong>No Fabricated Data:</strong> If an upstream real-time feed is
            unreachable or returns stale timestamps (&gt;120 seconds old), ZTransit
            displays the exact status and never generates simulated bus movements.
          </li>
          <li>
            <strong>Timetable vs. Traffic:</strong> Journey Planner results and Stop
            Explorer departure boards are computed strictly from published GTFS static
            timetables and active service calendars—they do not predict road traffic
            delays or unscheduled cancellations.
          </li>
          <li>
            <strong>Unmatched Vehicles:</strong> Some buses report valid GPS
            coordinates without an active GTFS <span className="font-mono">tripId</span>;
            these can be toggled on or off in Live Tracking.
          </li>
          <li>
            <strong>Coordinate Validation:</strong> All incoming GPS records are
            validated on the backend to reject non-finite or zeroed coordinates before
            rendering on the map.
          </li>
        </ul>
      </section>

      {/* Third-Party Data Sources */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Upstream Data Sources &amp; Standards
          </h3>
          <span className="text-xs text-slate-500">Public Open Feeds</span>
        </div>
        <div className="divide-y divide-slate-100">
          {DATA_SOURCES.map((src) => (
            <div
              key={src.url}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900">
                  {src.name}
                </div>
                <div className="text-xs text-slate-600">{src.purpose}</div>
                <div className="font-mono text-[11px] text-slate-500 break-all">
                  {src.url}
                </div>
              </div>
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Open source</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* Technology Stack & Attribution */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <Layers className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold text-slate-900">
            Technology Stack &amp; Attribution
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600">
          <div>
            <div className="font-semibold text-slate-900 mb-1">Frontend</div>
            <div>
              React, Vite, React Router, Tailwind CSS, Lucide Icons, Leaflet &amp;
              React-Leaflet with OpenStreetMap tiles.
            </div>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-1">Backend</div>
            <div>
              Node.js, Express.js, Native Fetch API, CORS, dotenv, and streaming
              GTFS ZIP indexing via <span className="font-mono">yauzl</span>.
            </div>
          </div>
        </div>
        <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
          Map data &copy;{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="text-blue-700 hover:underline"
          >
            OpenStreetMap contributors
          </a>
          . Transit feeds provided via{' '}
          <a
            href="https://github.com/reclaimchennai/India_GTFS"
            target="_blank"
            rel="noreferrer"
            className="text-blue-700 hover:underline"
          >
            Reclaim Chennai India GTFS
          </a>
          .
        </div>
      </section>
    </div>
  );
}
