import type {
  JourneySearchResponse,
  RouteDetail,
  RouteSummary,
  StopDeparture,
  StopSummary,
  TransitlandEnrichmentResponse,
  TransportStatusResponse,
  VehiclesResponse,
} from '../types/transit.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  public status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  options?: { signal?: AbortSignal; allowNonOkStatus?: number[] }
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    signal: options?.signal,
    headers: { Accept: 'application/json' },
  });

  const payload = await res.json().catch(() => null);

  const isAllowed = options?.allowNonOkStatus?.includes(res.status) ?? false;
  if (!res.ok && !isAllowed) {
    const msg =
      payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed with HTTP ${res.status}`;
    throw new ApiError(msg, res.status);
  }

  if (!payload) {
    throw new ApiError('Empty or invalid JSON response from server', res.status);
  }

  return payload as T;
}

export async function fetchTransportStatus(signal?: AbortSignal) {
  return requestJson<TransportStatusResponse>('/api/transport/status', { signal });
}

export async function fetchVehicles(
  params: {
    routeId?: string;
    q?: string;
    onTripOnly?: boolean;
    limit?: number;
  },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.routeId) qs.set('routeId', params.routeId);
  if (params.q) qs.set('q', params.q);
  if (params.onTripOnly) qs.set('onTripOnly', 'true');
  if (params.limit) qs.set('limit', String(params.limit));
  const queryStr = qs.toString();
  return requestJson<VehiclesResponse>(
    `/api/transport/vehicles${queryStr ? `?${queryStr}` : ''}`,
    { signal, allowNonOkStatus: [503] }
  );
}

export async function searchRoutes(
  params: { q?: string; limit?: number; offset?: number },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  return requestJson<{
    ok: boolean;
    query: string;
    total: number;
    limit: number;
    offset: number;
    routes: RouteSummary[];
  }>(`/api/routes?${qs.toString()}`, { signal });
}

export async function fetchRouteDetail(routeId: string, signal?: AbortSignal) {
  return requestJson<{ ok: boolean; route: RouteDetail }>(
    `/api/routes/${encodeURIComponent(routeId)}`,
    { signal }
  );
}

export async function fetchRouteTransitland(
  routeId: string,
  signal?: AbortSignal
) {
  return requestJson<TransitlandEnrichmentResponse>(
    `/api/routes/${encodeURIComponent(routeId)}/transitland`,
    { signal }
  );
}

export async function searchStops(
  params: { q?: string; limit?: number; offset?: number },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  return requestJson<{
    ok: boolean;
    query: string;
    total: number;
    limit: number;
    offset: number;
    stops: StopSummary[];
  }>(`/api/stops?${qs.toString()}`, { signal });
}

export async function fetchStopDetail(stopId: string, signal?: AbortSignal) {
  return requestJson<{
    ok: boolean;
    stop: StopSummary;
    routes: RouteSummary[];
  }>(`/api/stops/${encodeURIComponent(stopId)}`, { signal });
}

export async function fetchStopTimes(
  stopId: string,
  params: {
    date?: string;
    routeId?: string;
    fromTime?: string;
    upcoming?: boolean;
    limit?: number;
  },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.date) qs.set('date', params.date);
  if (params.routeId) qs.set('routeId', params.routeId);
  if (params.fromTime) qs.set('fromTime', params.fromTime);
  if (params.upcoming) qs.set('upcoming', 'true');
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  return requestJson<{
    ok: boolean;
    scheduleType: string;
    stop: StopSummary;
    date: string;
    totalMatching: number;
    departures: StopDeparture[];
  }>(`/api/stops/${encodeURIComponent(stopId)}/times?${qs.toString()}`, { signal });
}

export async function searchJourneys(
  params: {
    from: string;
    to: string;
    date: string;
    afterTime?: string;
    limit?: number;
  },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams({
    from: params.from,
    to: params.to,
    date: params.date,
  });
  if (params.afterTime) qs.set('afterTime', params.afterTime);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  return requestJson<JourneySearchResponse>(`/api/journey?${qs.toString()}`, {
    signal,
  });
}
