# ZTransit System Architecture

## 1. High-Level Overview

ZTransit follows a clean client-server architecture separating geographic UI rendering from high-throughput GTFS static indexing and real-time feed aggregation.

```
[ React + Leaflet SPA ]  <── HTTP/JSON (/api/*) ──>  [ Express.js Backend ]
         │                                                  │        │
         │ Map Tiles                                        │        │
         ▼                                                  ▼        ▼
[ OpenStreetMap CDN ]                         [ Reclaim GTFS-RT ]  [ MTC GTFS ZIP ]
                                              (vehicle_positions,   (mtc.zip cached
                                               trip_updates,         & indexed in
                                               status.json)          TypedArrays)
```

## 2. Backend Data Flow

### GTFS Static Pipeline (`backend/services/gtfsStaticService.ts`)
1. **Download & Disk Cache:** On startup (`warmUp()`), the backend checks `<tmpdir>/ztransit-cache/mtc.zip`. If missing or older than `GTFS_CACHE_TTL_MS` (12h), it streams the ZIP from Reclaim Chennai to disk atomically. If an upstream download fails while a stale disk cache exists, it gracefully falls back to the cached archive.
2. **Streaming ZIP Ingestion (`yauzl`):**
   - Pass 1 reads `agency.txt`, `feed_info.txt`, `calendar.txt`, `calendar_dates.txt` (if present), `routes.txt`, and `stops.txt`.
   - Pass 2 streams `trips.txt` (~51,700 rows) line by line.
   - Pass 3 streams `stop_times.txt` (~1.49M rows, 67.6 MB) into compact TypedArrays (`Uint32Array`, `Int32Array`, `Uint16Array`), using ~24 MB of memory instead of ~600+ MB of heap objects.
3. **In-Memory Indexes:**
   - `stopRows`: Per-stop posting lists sorted by departure time in seconds, enabling sub-5ms stop timetable queries and sub-20ms direct journey planning.
   - `routeDirections`: Canonical longest-trip stop sequences per `(route, direction_id)` plus sorted origin departure samples.
   - `stopRoutes`: Direct mapping from each stop to all serving routes.

### GTFS-Realtime Pipeline (`backend/services/realtimeService.ts`)
1. Fetches `status.json`, `vehicle_positions.json`, and `trip_updates.json` using Node's native `fetch` with `AbortController` timeouts (10s–15s).
2. Caches normalized responses for `RT_CACHE_TTL_MS` (10 seconds) so concurrent users do not overload upstream feeds while preserving fresh 20-second client polling.
3. Validates every GPS coordinate (`validateGpsCoordinates`) and enriches each vehicle/trip update with human-readable `routeShortName`, `routeLongName`, and `stopName` from `gtfsStaticService`.
4. Computes objective `freshness` (`LIVE`, `STALE`, `UNAVAILABLE`) from feed timestamps and upstream `ok` flags.

## 3. Frontend Architecture

- **API Client (`src/services/api.ts`):** Wraps `fetch` against `VITE_API_BASE_URL` (empty string for same-origin, Render URL for split Vercel deployment) with typed DTOs and `AbortSignal` cancellation on route/input changes.
- **Polling Hooks (`src/hooks/`):**
  - `useTransportStatus`: Polls `/api/transport/status` every 20s and fast-polls during cold-start GTFS indexing.
  - `useLiveVehicles`: Polls `/api/transport/vehicles` every 20s with a live countdown timer and instant manual refresh.
- **Interactive Maps (`src/components/LeafletMaps.tsx`):**
  - Renders OpenStreetMap tiles via `react-leaflet`.
  - Automatically switches between directional rotated SVG markers (when `<= 180` vehicles are displayed) and hardware-accelerated Canvas `CircleMarker` rendering (when displaying the full 2,600+ bus fleet) for smooth 60fps pan/zoom.
