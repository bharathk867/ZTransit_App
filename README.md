# ZTransit – Public Transport Assistant

ZTransit is a full-stack Chennai MTC public transport web application that helps passengers explore bus routes, inspect bus stops and departure timetables, plan direct timetable-based journeys, and track active buses on an interactive map using genuine GTFS static schedules and GTFS-Realtime feeds.

## Features

- **Home Dashboard:** Real-time transport feed status (`LIVE` / `STALE` / `UNAVAILABLE`), dynamic GTFS dataset coverage metrics, quick journey search, and direct navigation to every module.
- **Bus Route Explorer:** Search MTC routes by route number or corridor name, inspect direction-specific ordered stop sequences plotted on a Leaflet/OpenStreetMap map, and view scheduled trip departure times.
- **Bus Stop Explorer:** Search stops by name or GTFS `stop_id`, view exact geographic coordinates on a map, inspect all routes serving the stop, and browse scheduled departures filtered by date, route, or upcoming time.
- **Live Bus Tracking:** Interactive Chennai map polling Reclaim Chennai's GTFS-Realtime vehicle positions feed every 20 seconds, with GPS validation, route/text filtering, bearing indicators, vehicle popups, and honest freshness/error states.
- **Timetable Journey Planner:** Direct trip search between any two bus stops respecting active service calendars (`calendar.txt` / `calendar_dates.txt`) and `stop_sequence` ordering, calculating scheduled duration from `stop_times.txt`.
- **About & Data Sources:** Transparent documentation of static vs. real-time feeds, freshness thresholds, limitations, and OpenStreetMap attribution.

## Technology Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, React Router, Lucide React, Leaflet & React-Leaflet, OpenStreetMap tiles.
- **Backend:** Node.js, Express.js, Native Fetch API, `cors`, `dotenv`, `yauzl` (streaming ZIP parser).
- **Transport Data:** Chennai MTC GTFS Static (`mtc.zip`) and Reclaim Chennai GTFS-Realtime JSON feeds.

## Project Structure

```
ZTransit/
  backend/
    controllers/        # Express route handlers & input validation
    routes/             # /api route definitions
    services/           # GTFS static indexer & GTFS-RT fetch/cache services
    utils/              # CSV parser, GTFS time/date helpers, GPS validators
    app.ts              # Express app factory (CORS, headers, error handling)
    server.ts           # Standalone backend entry point (Render / Node)
  src/
    components/         # AppShell, BrandLogo, StopAutocomplete, LeafletMaps
    hooks/              # 20s polling hooks for status & live vehicles
    pages/              # Dashboard, Routes, Stops, LiveTracking, Journey, About
    services/           # Typed frontend API client
    types/              # Shared API response TypeScript interfaces
    App.tsx             # React Router configuration
    main.tsx            # Application entry point
  docs/
    API_DOCUMENTATION.md
    ARCHITECTURE.md
  postman/
    ZTransit.postman_collection.json
  server.ts             # Unified full-stack dev/prod Express + Vite server
  vercel.json           # Vercel SPA rewrite configuration
  .env.example
  package.json
```

## Installation & Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables (optional — sensible public defaults exist):**
   ```bash
   cp .env.example .env
   ```

3. **Run the unified full-stack application (Express API + Vite on port 3000):**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Or run backend and frontend separately:**
   ```bash
   # Terminal 1: Standalone Express API (default port 4000)
   PORT=4000 npm run dev:backend

   # Terminal 2: Vite frontend pointing to backend
   VITE_API_BASE_URL=http://localhost:4000 npx vite --port=5173
   ```

## Environment Variables

See `.env.example` for all supported variables:
- `PORT`: Server listening port (`3000` for unified server, `4000` for standalone backend).
- `GTFS_STATIC_URL`: Static GTFS ZIP URL (default `https://maps.reclaim.city/gtfs/mtc.zip`).
- `GTFS_RT_VEHICLE_POSITIONS_URL`: Live vehicle positions JSON feed URL.
- `GTFS_RT_TRIP_UPDATES_URL`: Live trip updates JSON feed URL.
- `GTFS_RT_STATUS_URL`: Feed status JSON URL.
- `GTFS_CACHE_TTL_MS`: Static GTFS cache lifetime in milliseconds (default `43200000` / 12 hours).
- `RT_CACHE_TTL_MS`: Realtime feed cache lifetime in milliseconds (default `10000` / 10 seconds).
- `CORS_ORIGIN`: Comma-separated allowed origins for production CORS (e.g. `https://ztransit.vercel.app`).
- `VITE_API_BASE_URL`: Frontend API origin when deployed separately from the backend.
- `TRANSITLAND_API_KEY`: Optional server-side Transitland REST API v2 key for route metadata & GeoJSON geometry enrichment.
- `TRANSITLAND_BASE_URL`: Transitland REST API v2 base URL (default `https://transit.land/api/v2/rest`).

## Data Sources

- Static Chennai MTC GTFS: `https://maps.reclaim.city/gtfs/mtc.zip`
- Live Vehicle Positions: `https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json`
- Live Trip Updates: `https://maps.reclaim.city/mapsv2/rt/trip_updates.json`
- Feed Status: `https://maps.reclaim.city/mapsv2/rt/status.json`
- India GTFS Documentation: `https://github.com/reclaimchennai/India_GTFS`
- GTFS Standard: `https://gtfs.org/documentation/overview/`

## Deployment

### Unified Node.js Deployment (Single Origin)
```bash
npm run build
npm start
```

### Split Deployment (Vercel Frontend + Render Backend)
1. **Backend on Render:**
   - Build Command: `npm install`
   - Start Command: `npm run start:backend`
   - Environment Variables: `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app`
2. **Frontend on Vercel:**
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variables: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
   - `vercel.json` is included to rewrite client-side routes to `index.html`.
