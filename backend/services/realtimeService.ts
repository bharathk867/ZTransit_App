import { validateGpsCoordinates } from '../utils/validators.js';
import { gtfsStaticService } from './gtfsStaticService.js';

export type FeedFreshness = 'LIVE' | 'STALE' | 'UNAVAILABLE';

export interface NormalizedFeedStatus {
  freshness: FeedFreshness;
  network: string;
  ok: boolean;
  feedTimestamp: number | null;
  feedTimestampIso: string | null;
  feedAgeSeconds: number | null;
  newestFixAgeSeconds: number | null;
  vehiclesCount: number;
  onTripCount: number;
  onRouteCount: number;
  tripUpdatesCount: number;
  stopTimeUpdatesCount: number;
  staticFeedVersion: string | null;
  fetchedAt: string;
  error: string | null;
}

export interface NormalizedVehicle {
  id: string;
  vehicleLabel: string;
  licensePlate: string | null;
  latitude: number;
  longitude: number;
  bearing: number | null;
  timestamp: number | null;
  timestampIso: string | null;
  ageSeconds: number | null;
  inChennaiBounds: boolean;
  tripId: string | null;
  routeId: string | null;
  routeShortName: string | null;
  routeLongName: string | null;
  startDate: string | null;
  scheduleRelationship: string | null;
  currentStatus: string | null;
  currentStopSequence: number | null;
  stopId: string | null;
  stopName: string | null;
}

export interface NormalizedStopTimeUpdate {
  stopSequence: number | null;
  stopId: string | null;
  stopName: string | null;
  arrivalDelaySeconds: number | null;
  arrivalTime: number | null;
  arrivalTimeIso: string | null;
  departureDelaySeconds: number | null;
  departureTime: number | null;
  scheduleRelationship: string | null;
}

export interface NormalizedTripUpdate {
  id: string;
  tripId: string | null;
  routeId: string | null;
  routeShortName: string | null;
  routeLongName: string | null;
  startDate: string | null;
  vehicleId: string | null;
  vehicleLabel: string | null;
  timestamp: number | null;
  timestampIso: string | null;
  stopTimeUpdates: NormalizedStopTimeUpdate[];
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const DEFAULT_STATUS_URL = 'https://maps.reclaim.city/mapsv2/rt/status.json';
const DEFAULT_VP_URL = 'https://maps.reclaim.city/mapsv2/rt/vehicle_positions.json';
const DEFAULT_TU_URL = 'https://maps.reclaim.city/mapsv2/rt/trip_updates.json';
const STALE_THRESHOLD_SECONDS = 120; // >2 minutes old is considered STALE

function getRtCacheTtlMs(): number {
  const val = Number(process.env.RT_CACHE_TTL_MS);
  return Number.isFinite(val) && val > 0 ? val : 10_000; // 10s server cache
}

async function fetchUpstreamJson(url: string, timeoutMs = 10_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ZTransit-Assistant/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`Upstream feed returned HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function parseUnixSec(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.floor(num);
}

function computeFreshness(
  okFlag: boolean,
  feedTimestampSec: number | null,
  reportedAgeSec: number | null
): { freshness: FeedFreshness; ageSec: number | null } {
  const nowSec = Math.floor(Date.now() / 1000);
  const ageSec =
    feedTimestampSec !== null
      ? Math.max(0, nowSec - feedTimestampSec)
      : reportedAgeSec;

  if (!okFlag) {
    return { freshness: 'STALE', ageSec };
  }
  if (ageSec === null || ageSec > STALE_THRESHOLD_SECONDS) {
    return { freshness: 'STALE', ageSec };
  }
  return { freshness: 'LIVE', ageSec };
}

class RealtimeService {
  private statusCache: CacheEntry<NormalizedFeedStatus> | null = null;
  private vehiclesCache: CacheEntry<{
    freshness: FeedFreshness;
    feedTimestamp: number | null;
    feedTimestampIso: string | null;
    feedAgeSeconds: number | null;
    feedVersion: string | null;
    fetchedAt: string;
    totalRawEntities: number;
    invalidCoordinatesFiltered: number;
    vehicles: NormalizedVehicle[];
    error: string | null;
  }> | null = null;
  private tripUpdatesCache: CacheEntry<{
    freshness: FeedFreshness;
    feedTimestamp: number | null;
    feedTimestampIso: string | null;
    feedAgeSeconds: number | null;
    feedVersion: string | null;
    fetchedAt: string;
    tripUpdates: NormalizedTripUpdate[];
    error: string | null;
  }> | null = null;

  public async getFeedStatus(): Promise<NormalizedFeedStatus> {
    if (this.statusCache && Date.now() < this.statusCache.expiresAt) {
      return this.statusCache.data;
    }

    const url = process.env.GTFS_RT_STATUS_URL || DEFAULT_STATUS_URL;
    const fetchedAt = new Date().toISOString();

    try {
      const raw = (await fetchUpstreamJson(url)) as Record<string, unknown>;
      const feedTimestamp = parseUnixSec(raw.generated ?? raw.feed_time);
      const newestFixAge =
        typeof raw.newest_fix_age_s === 'number' ? raw.newest_fix_age_s : null;
      const ok = Boolean(raw.ok);
      const { freshness, ageSec } = computeFreshness(ok, feedTimestamp, newestFixAge);

      const normalized: NormalizedFeedStatus = {
        freshness,
        network: typeof raw.network === 'string' ? raw.network : 'mtc',
        ok,
        feedTimestamp,
        feedTimestampIso: feedTimestamp
          ? new Date(feedTimestamp * 1000).toISOString()
          : typeof raw.generated_iso === 'string'
            ? raw.generated_iso
            : null,
        feedAgeSeconds: ageSec,
        newestFixAgeSeconds: newestFixAge,
        vehiclesCount: typeof raw.vehicles === 'number' ? raw.vehicles : 0,
        onTripCount: typeof raw.on_trip === 'number' ? raw.on_trip : 0,
        onRouteCount: typeof raw.on_route === 'number' ? raw.on_route : 0,
        tripUpdatesCount: typeof raw.trip_updates === 'number' ? raw.trip_updates : 0,
        stopTimeUpdatesCount:
          typeof raw.stop_time_updates === 'number' ? raw.stop_time_updates : 0,
        staticFeedVersion:
          typeof raw.static_feed_version === 'string' ? raw.static_feed_version : null,
        fetchedAt,
        error: typeof raw.error === 'string' ? raw.error : null,
      };

      this.statusCache = {
        data: normalized,
        expiresAt: Date.now() + getRtCacheTtlMs(),
      };
      return normalized;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach status feed';
      return {
        freshness: 'UNAVAILABLE',
        network: 'mtc',
        ok: false,
        feedTimestamp: null,
        feedTimestampIso: null,
        feedAgeSeconds: null,
        newestFixAgeSeconds: null,
        vehiclesCount: 0,
        onTripCount: 0,
        onRouteCount: 0,
        tripUpdatesCount: 0,
        stopTimeUpdatesCount: 0,
        staticFeedVersion: null,
        fetchedAt,
        error: msg,
      };
    }
  }

  public async getVehiclePositions() {
    if (this.vehiclesCache && Date.now() < this.vehiclesCache.expiresAt) {
      return this.vehiclesCache.data;
    }

    const url = process.env.GTFS_RT_VEHICLE_POSITIONS_URL || DEFAULT_VP_URL;
    const fetchedAt = new Date().toISOString();

    try {
      const raw = (await fetchUpstreamJson(url)) as {
        header?: { timestamp?: string | number; feedVersion?: string };
        entity?: Array<Record<string, unknown>>;
      };

      const entities = Array.isArray(raw?.entity) ? raw.entity : [];
      const feedTimestamp = parseUnixSec(raw?.header?.timestamp);
      const { freshness, ageSec } = computeFreshness(
        entities.length > 0,
        feedTimestamp,
        null
      );

      // Enrich with static GTFS route/stop names if loaded (without blocking forever if still booting)
      let routeMap: Map<string, { routeShortName: string; routeLongName: string }> | null =
        null;
      let stopMap: Map<string, string> | null = null;
      if (gtfsStaticService.getStatus().loaded) {
        routeMap = await gtfsStaticService.getRouteSummaryMap();
        stopMap = await gtfsStaticService.getStopNameMap();
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const vehicles: NormalizedVehicle[] = [];
      let invalidCoordinatesFiltered = 0;

      for (const ent of entities) {
        const vObj = ent?.vehicle as Record<string, unknown> | undefined;
        if (!vObj) continue;

        const pos = vObj.position as Record<string, unknown> | undefined;
        const gps = validateGpsCoordinates(pos?.latitude, pos?.longitude);
        if (!gps.valid) {
          invalidCoordinatesFiltered++;
          continue;
        }

        const vMeta = (vObj.vehicle as Record<string, unknown> | undefined) ?? {};
        const trip = vObj.trip as Record<string, unknown> | undefined;

        const id = String(vMeta.id ?? ent.id ?? '').trim();
        if (!id) continue;

        const ts = parseUnixSec(vObj.timestamp);
        const routeId = trip?.routeId ? String(trip.routeId).trim() : null;
        const stopId = vObj.stopId ? String(vObj.stopId).trim() : null;
        const matchedRoute = routeId && routeMap ? routeMap.get(routeId) : undefined;
        const bearingRaw = pos?.bearing !== undefined ? Number(pos.bearing) : null;

        vehicles.push({
          id,
          vehicleLabel: String(vMeta.label ?? id).trim(),
          licensePlate: vMeta.licensePlate ? String(vMeta.licensePlate).trim() : null,
          latitude: gps.lat,
          longitude: gps.lon,
          bearing:
            bearingRaw !== null && Number.isFinite(bearingRaw) ? bearingRaw : null,
          timestamp: ts,
          timestampIso: ts ? new Date(ts * 1000).toISOString() : null,
          ageSeconds: ts ? Math.max(0, nowSec - ts) : null,
          inChennaiBounds: gps.inChennaiBounds,
          tripId: trip?.tripId ? String(trip.tripId).trim() : null,
          routeId,
          routeShortName: matchedRoute?.routeShortName ?? routeId,
          routeLongName: matchedRoute?.routeLongName ?? null,
          startDate: trip?.startDate ? String(trip.startDate).trim() : null,
          scheduleRelationship: trip?.scheduleRelationship
            ? String(trip.scheduleRelationship).trim()
            : null,
          currentStatus: vObj.currentStatus ? String(vObj.currentStatus).trim() : null,
          currentStopSequence:
            typeof vObj.currentStopSequence === 'number'
              ? vObj.currentStopSequence
              : null,
          stopId,
          stopName: stopId && stopMap ? (stopMap.get(stopId) ?? null) : null,
        });
      }

      const result = {
        freshness,
        feedTimestamp,
        feedTimestampIso: feedTimestamp
          ? new Date(feedTimestamp * 1000).toISOString()
          : null,
        feedAgeSeconds: ageSec,
        feedVersion: raw?.header?.feedVersion ? String(raw.header.feedVersion) : null,
        fetchedAt,
        totalRawEntities: entities.length,
        invalidCoordinatesFiltered,
        vehicles,
        error: null,
      };

      this.vehiclesCache = {
        data: result,
        expiresAt: Date.now() + getRtCacheTtlMs(),
      };
      return result;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to reach vehicle positions feed';
      return {
        freshness: 'UNAVAILABLE' as FeedFreshness,
        feedTimestamp: null,
        feedTimestampIso: null,
        feedAgeSeconds: null,
        feedVersion: null,
        fetchedAt,
        totalRawEntities: 0,
        invalidCoordinatesFiltered: 0,
        vehicles: [],
        error: msg,
      };
    }
  }

  public async getTripUpdates() {
    if (this.tripUpdatesCache && Date.now() < this.tripUpdatesCache.expiresAt) {
      return this.tripUpdatesCache.data;
    }

    const url = process.env.GTFS_RT_TRIP_UPDATES_URL || DEFAULT_TU_URL;
    const fetchedAt = new Date().toISOString();

    try {
      const raw = (await fetchUpstreamJson(url, 15_000)) as {
        header?: { timestamp?: string | number; feedVersion?: string };
        entity?: Array<Record<string, unknown>>;
      };

      const entities = Array.isArray(raw?.entity) ? raw.entity : [];
      const feedTimestamp = parseUnixSec(raw?.header?.timestamp);
      const { freshness, ageSec } = computeFreshness(
        entities.length > 0,
        feedTimestamp,
        null
      );

      let routeMap: Map<string, { routeShortName: string; routeLongName: string }> | null =
        null;
      let stopMap: Map<string, string> | null = null;
      if (gtfsStaticService.getStatus().loaded) {
        routeMap = await gtfsStaticService.getRouteSummaryMap();
        stopMap = await gtfsStaticService.getStopNameMap();
      }

      const tripUpdates: NormalizedTripUpdate[] = [];
      for (const ent of entities) {
        const tu = ent?.tripUpdate as Record<string, unknown> | undefined;
        if (!tu) continue;

        const trip = (tu.trip as Record<string, unknown> | undefined) ?? {};
        const veh = (tu.vehicle as Record<string, unknown> | undefined) ?? {};
        const routeId = trip.routeId ? String(trip.routeId).trim() : null;
        const matchedRoute = routeId && routeMap ? routeMap.get(routeId) : undefined;
        const ts = parseUnixSec(tu.timestamp);

        const rawUpdates = Array.isArray(tu.stopTimeUpdate) ? tu.stopTimeUpdate : [];
        const stopTimeUpdates: NormalizedStopTimeUpdate[] = rawUpdates.map((stu) => {
          const obj = stu as Record<string, unknown>;
          const arr = obj.arrival as Record<string, unknown> | undefined;
          const dep = obj.departure as Record<string, unknown> | undefined;
          const stopId = obj.stopId ? String(obj.stopId).trim() : null;
          const arrTime = parseUnixSec(arr?.time);
          const depTime = parseUnixSec(dep?.time);
          return {
            stopSequence:
              typeof obj.stopSequence === 'number' ? obj.stopSequence : null,
            stopId,
            stopName: stopId && stopMap ? (stopMap.get(stopId) ?? null) : null,
            arrivalDelaySeconds:
              typeof arr?.delay === 'number' ? arr.delay : null,
            arrivalTime: arrTime,
            arrivalTimeIso: arrTime ? new Date(arrTime * 1000).toISOString() : null,
            departureDelaySeconds:
              typeof dep?.delay === 'number' ? dep.delay : null,
            departureTime: depTime,
            scheduleRelationship: obj.scheduleRelationship
              ? String(obj.scheduleRelationship).trim()
              : null,
          };
        });

        tripUpdates.push({
          id: String(ent.id ?? ''),
          tripId: trip.tripId ? String(trip.tripId).trim() : null,
          routeId,
          routeShortName: matchedRoute?.routeShortName ?? routeId,
          routeLongName: matchedRoute?.routeLongName ?? null,
          startDate: trip.startDate ? String(trip.startDate).trim() : null,
          vehicleId: veh.id ? String(veh.id).trim() : null,
          vehicleLabel: veh.label ? String(veh.label).trim() : null,
          timestamp: ts,
          timestampIso: ts ? new Date(ts * 1000).toISOString() : null,
          stopTimeUpdates,
        });
      }

      const result = {
        freshness,
        feedTimestamp,
        feedTimestampIso: feedTimestamp
          ? new Date(feedTimestamp * 1000).toISOString()
          : null,
        feedAgeSeconds: ageSec,
        feedVersion: raw?.header?.feedVersion ? String(raw.header.feedVersion) : null,
        fetchedAt,
        tripUpdates,
        error: null,
      };

      this.tripUpdatesCache = {
        data: result,
        expiresAt: Date.now() + getRtCacheTtlMs(),
      };
      return result;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to reach trip updates feed';
      return {
        freshness: 'UNAVAILABLE' as FeedFreshness,
        feedTimestamp: null,
        feedTimestampIso: null,
        feedAgeSeconds: null,
        feedVersion: null,
        fetchedAt,
        tripUpdates: [],
        error: msg,
      };
    }
  }
}

export const realtimeService = new RealtimeService();
