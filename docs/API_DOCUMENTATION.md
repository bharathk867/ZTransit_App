# ZTransit API Documentation

## 1. Third-Party Data Sources

ZTransit integrates directly with Reclaim Chennai's public GTFS and GTFS-Realtime feeds. No API key or authentication header is required.

| Feed | URL | Method | Format | Update / Cache Policy |
| :--- | :--- | :--- | :--- | :--- |
| Static MTC GTFS | `https://maps.reclaim.city/gtfs/mtc.zip` | `GET` | ZIP (CSV `.txt` files) | Cached 12 hours on disk + memory (`~14.5 MB` ZIP) |
| Feed Status | `https://maps.reclaim.city/mapsv2/rt/status.json` | `GET` | JSON | Cached 10 seconds in backend; polled every 20s by UI |
| Vehicle Positions | `https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json` | `GET` | GTFS-RT JSON v2.0 | Cached 10 seconds in backend; polled every 20s by UI |
| Trip Updates | `https://maps.reclaim.city/mapsv2/rt/trip_updates.json` | `GET` | GTFS-RT JSON v2.0 | Cached 10 seconds in backend; polled every 20s by UI |

### Inspected Upstream Feed Structure

1. **`status.json`** returns fields including `network`, `generated` (UNIX epoch seconds), `generated_iso`, `ok` (boolean), `vehicles`, `on_trip`, `on_route`, `trip_updates`, `stop_time_updates`, `newest_fix_age_s`, and `static_feed_version`.
2. **`vehicle_positions.json`** returns a GTFS-Realtime `FULL_DATASET` envelope (`header.timestamp`, `header.feedVersion`, `entity[]`). Each entity contains `id`, `vehicle.position` (`latitude`, `longitude`, `bearing`), `vehicle.timestamp`, `vehicle.vehicle` (`id`, `label`, `licensePlate`), and optional `vehicle.trip` (`tripId`, `startDate`, `scheduleRelationship`, `routeId`), `currentStatus` (`STOPPED_AT`, `IN_TRANSIT_TO`), and `stopId`.
3. **`trip_updates.json`** returns `header` + `entity[]` with `tripUpdate.trip`, `tripUpdate.vehicle`, and `tripUpdate.stopTimeUpdate[]` (`stopSequence`, `stopId`, `arrival.delay`, `arrival.time`).
4. **`mtc.zip`** contains `agency.txt`, `calendar.txt`, `feed_info.txt`, `routes.txt`, `stops.txt`, `trips.txt`, `stop_times.txt` (~1.49M rows), and `shapes.txt`. Note that `calendar_dates.txt` is optional and currently omitted in this feed.

### Data Parsing & Freshness Rules

- **GPS Validation:** Coordinates must be finite numbers with `-90 <= lat <= 90`, `-180 <= lon <= 180`, and non-zero `(0,0)`. Invalid records are filtered out and counted in `invalidCoordinatesFiltered`.
- **Freshness Computation:**
  - `LIVE`: Upstream request succeeded, `ok === true`, and feed timestamp age `<= 120` seconds.
  - `STALE`: Upstream succeeded, but feed age `> 120` seconds or `ok === false`.
  - `UNAVAILABLE`: Upstream network error, timeout (10s/15s), or non-2xx HTTP status.

---

## 2. Backend REST API Endpoints

All endpoints return JSON (`Content-Type: application/json`).

### `GET /api/health`
Returns API health and GTFS static index readiness.

**Response `200 OK`:**
```json
{
  "ok": true,
  "service": "ZTransit API",
  "timestamp": "2026-12-11T10:10:00.000Z",
  "gtfsStatic": {
    "loaded": true,
    "loading": false,
    "loadedAt": "2026-12-11T10:09:45.000Z",
    "stats": {
      "routes": 1135,
      "stops": 3834,
      "trips": 51743,
      "stopTimes": 1488562,
      "feedVersion": "chennai-one-2026-10-17+loopfix-2026-12-06",
      "agencyName": "Metropolitan Transport Corporation (Chennai)"
    }
  }
}
```

### `GET /api/transport/status`
Returns combined GTFS-Realtime feed health and GTFS static summary.

### `GET /api/transport/vehicles`
Returns validated live bus positions enriched with static route and stop names.

**Query Parameters:**
- `routeId` (optional): Exact `routeId` or `routeShortName` filter (e.g. `102`).
- `q` (optional): Case-insensitive filter across vehicle ID, route, and stop name.
- `onTripOnly` (optional): Set to `true` to return only buses matched to an active trip.
- `limit` (optional): `1..5000` (default `1500`).

**Status Codes:** `200 OK` when `LIVE` or `STALE`; `503 Service Unavailable` when upstream feed is `UNAVAILABLE`.

### `GET /api/transport/trip-updates`
Returns normalized GTFS-Realtime trip updates.

**Query Parameters:** `routeId`, `tripId`, `limit` (`1..1000`, default `100`).

### `GET /api/routes`
Searches static MTC bus routes by route number, route name, or terminal stop.

**Query Parameters:** `q` (optional), `limit` (`1..200`, default `40`), `offset` (`>=0`, default `0`).

### `GET /api/routes/:routeId`
Returns full details for a route including direction-grouped ordered stop lists, road-following GTFS `shapes.txt` polyline coordinates (`shapePoints`), calculated `routeDistanceKm`, and sample origin departures.

**Status Codes:** `200 OK`, `400 Bad Request` (invalid identifier), `404 Not Found`.

### `GET /api/routes/:routeId/transitland`
Queries Transitland REST API v2 (`/rest/routes`) on the backend using `process.env.TRANSITLAND_API_KEY` (server-side only) to fetch Transitland Onestop ID metadata and GeoJSON route geometry polylines. When `TRANSITLAND_API_KEY` is not set, returns `configured: false` gracefully without exposing errors.

### `GET /api/stops`
Searches bus stops by `stop_name` or `stop_id`.

**Query Parameters:** `q`, `limit` (`1..200`, default `40`), `offset` (`>=0`).

### `GET /api/stops/:stopId`
Returns stop metadata, coordinates, and all routes serving the stop.

### `GET /api/stops/:stopId/times`
Returns scheduled departures at a stop from `stop_times.txt` filtered by active service calendar.

**Query Parameters:**
- `date` (optional): `YYYY-MM-DD` (defaults to today in `Asia/Kolkata`).
- `routeId` (optional): Filter departures by route.
- `fromTime` (optional): `HH:MM` or `HH:MM:SS` (supports GTFS `>=24:00:00`).
- `upcoming` (optional): `true` to filter from current Chennai local time.
- `limit` (optional): `1..500` (default `100`).

### `GET /api/journey`
Finds direct scheduled GTFS trips serving `from` and `to` in ascending `stop_sequence` order on active service calendars.

**Query Parameters:**
- `from` (required): Origin `stop_id`.
- `to` (required): Destination `stop_id`.
- `date` (optional): `YYYY-MM-DD` (defaults to today in `Asia/Kolkata`).
- `afterTime` (optional): `HH:MM` or `HH:MM:SS`.
- `limit` (optional): `1..200` (default `60`).

**Status Codes:** `200 OK`, `400 Bad Request` (missing/identical stops or invalid date/time), `404 Not Found` (unknown stop ID).

---

## 3. Error Handling

All validation failures and upstream errors return a consistent JSON structure without exposing internal stack traces or environment variables:
```json
{
  "ok": false,
  "error": "Human-readable error message"
}
```
