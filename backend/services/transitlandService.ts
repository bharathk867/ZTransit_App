/**
 * Server-side integration with Transitland REST API v2.
 * Uses process.env.TRANSITLAND_API_KEY exclusively on the backend.
 */

export interface TransitlandRouteMatch {
  onestopId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
  routeTextColor: string | null;
  agencyName: string | null;
  agencyOnestopId: string | null;
  feedOnestopId: string | null;
  feedVersionSha1: string | null;
  polylines: Array<Array<[number, number]>>;
}

export interface TransitlandEnrichmentResponse {
  configured: boolean;
  available: boolean;
  source: 'transitland_v2';
  queryRoute: string;
  match: TransitlandRouteMatch | null;
  fetchedAt: string;
  error: string | null;
}

interface CacheItem {
  data: TransitlandEnrichmentResponse;
  expiresAt: number;
}

const DEFAULT_TRANSITLAND_BASE = 'https://transit.land/api/v2/rest';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const CHENNAI_LAT = 13.0827;
const CHENNAI_LON = 80.2707;
const CHENNAI_RADIUS_M = 40000;

function extractPolylinesFromGeoJson(geometry: unknown): Array<Array<[number, number]>> {
  if (!geometry || typeof geometry !== 'object') return [];
  const geo = geometry as { type?: string; coordinates?: unknown };
  const polylines: Array<Array<[number, number]>> = [];

  const toLatLonLine = (ring: unknown): Array<[number, number]> => {
    if (!Array.isArray(ring)) return [];
    const pts: Array<[number, number]> = [];
    for (const pt of ring) {
      if (Array.isArray(pt) && pt.length >= 2) {
        const lon = Number(pt[0]);
        const lat = Number(pt[1]);
        if (
          Number.isFinite(lat) &&
          Number.isFinite(lon) &&
          lat >= -90 &&
          lat <= 90 &&
          lon >= -180 &&
          lon <= 180
        ) {
          pts.push([lat, lon]);
        }
      }
    }
    return pts;
  };

  if (geo.type === 'LineString') {
    const line = toLatLonLine(geo.coordinates);
    if (line.length >= 2) polylines.push(line);
  } else if (geo.type === 'MultiLineString' && Array.isArray(geo.coordinates)) {
    for (const segment of geo.coordinates) {
      const line = toLatLonLine(segment);
      if (line.length >= 2) polylines.push(line);
    }
  }
  return polylines;
}

class TransitlandService {
  private cache = new Map<string, CacheItem>();

  public isConfigured(): boolean {
    return Boolean(process.env.TRANSITLAND_API_KEY?.trim());
  }

  public async getRouteEnrichment(
    routeShortName: string
  ): Promise<TransitlandEnrichmentResponse> {
    const cleanRoute = routeShortName.trim();
    const fetchedAt = new Date().toISOString();
    const apiKey = process.env.TRANSITLAND_API_KEY?.trim();

    if (!apiKey) {
      return {
        configured: false,
        available: false,
        source: 'transitland_v2',
        queryRoute: cleanRoute,
        match: null,
        fetchedAt,
        error:
          'TRANSITLAND_API_KEY is not configured in server environment variables.',
      };
    }

    const cacheKey = cleanRoute.toUpperCase();
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }

    const baseUrl = (
      process.env.TRANSITLAND_BASE_URL || DEFAULT_TRANSITLAND_BASE
    ).replace(/\/+$/, '');
    const params = new URLSearchParams({
      lat: String(CHENNAI_LAT),
      lon: String(CHENNAI_LON),
      radius: String(CHENNAI_RADIUS_M),
      route_short_name: cleanRoute,
      include_geometry: 'true',
      limit: '10',
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);

    try {
      const res = await fetch(`${baseUrl}/routes?${params.toString()}`, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          apikey: apiKey,
        },
      });

      if (res.status === 401 || res.status === 403) {
        return {
          configured: true,
          available: false,
          source: 'transitland_v2',
          queryRoute: cleanRoute,
          match: null,
          fetchedAt,
          error: 'Transitland API key was rejected by upstream (HTTP 401/403).',
        };
      }

      if (!res.ok) {
        return {
          configured: true,
          available: false,
          source: 'transitland_v2',
          queryRoute: cleanRoute,
          match: null,
          fetchedAt,
          error: `Transitland API returned HTTP ${res.status}.`,
        };
      }

      const payload = (await res.json()) as {
        routes?: Array<Record<string, unknown>>;
      };
      const routes = Array.isArray(payload?.routes) ? payload.routes : [];

      // Prefer exact route_short_name match (and MTC agency if present)
      const exactMatches = routes.filter(
        (r) =>
          String(r.route_short_name ?? '').trim().toUpperCase() ===
          cleanRoute.toUpperCase()
      );
      const candidates = exactMatches.length > 0 ? exactMatches : routes;
      const chosen =
        candidates.find((r) => {
          const agency = r.agency as Record<string, unknown> | undefined;
          const name = String(agency?.agency_name ?? '').toLowerCase();
          return name.includes('metropolitan') || name.includes('mtc') || name.includes('chennai');
        }) ?? candidates[0];

      if (!chosen) {
        const emptyRes: TransitlandEnrichmentResponse = {
          configured: true,
          available: true,
          source: 'transitland_v2',
          queryRoute: cleanRoute,
          match: null,
          fetchedAt,
          error: null,
        };
        this.cache.set(cacheKey, {
          data: emptyRes,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return emptyRes;
      }

      const agency = (chosen.agency as Record<string, unknown> | undefined) ?? {};
      const feedVersion =
        (chosen.feed_version as Record<string, unknown> | undefined) ?? {};
      const feed =
        (feedVersion.feed as Record<string, unknown> | undefined) ?? {};

      const match: TransitlandRouteMatch = {
        onestopId: String(chosen.onestop_id ?? ''),
        routeShortName: String(chosen.route_short_name ?? cleanRoute),
        routeLongName: String(chosen.route_long_name ?? ''),
        routeColor: chosen.route_color ? String(chosen.route_color) : null,
        routeTextColor: chosen.route_text_color
          ? String(chosen.route_text_color)
          : null,
        agencyName: agency.agency_name ? String(agency.agency_name) : null,
        agencyOnestopId: agency.onestop_id ? String(agency.onestop_id) : null,
        feedOnestopId: feed.onestop_id ? String(feed.onestop_id) : null,
        feedVersionSha1: feedVersion.sha1 ? String(feedVersion.sha1) : null,
        polylines: extractPolylinesFromGeoJson(chosen.geometry),
      };

      const successRes: TransitlandEnrichmentResponse = {
        configured: true,
        available: true,
        source: 'transitland_v2',
        queryRoute: cleanRoute,
        match,
        fetchedAt,
        error: null,
      };

      this.cache.set(cacheKey, {
        data: successRes,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return successRes;
    } catch (err) {
      return {
        configured: true,
        available: false,
        source: 'transitland_v2',
        queryRoute: cleanRoute,
        match: null,
        fetchedAt,
        error:
          err instanceof Error
            ? `Transitland request failed: ${err.message}`
            : 'Unable to reach Transitland API.',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const transitlandService = new TransitlandService();
