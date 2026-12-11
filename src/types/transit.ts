export type FeedFreshness = 'LIVE' | 'STALE' | 'UNAVAILABLE';

export interface RealtimeStatus {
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

export interface GtfsStaticStats {
  routes: number;
  stops: number;
  trips: number;
  stopTimes: number;
  feedVersion: string | null;
  agencyName: string | null;
}

export interface GtfsStaticStatus {
  loaded: boolean;
  loading: boolean;
  loadedAt: string | null;
  lastError: string | null;
  stats: GtfsStaticStats | null;
}

export interface TransportStatusResponse {
  ok: boolean;
  realtime: RealtimeStatus;
  gtfsStatic: GtfsStaticStatus;
  transitland?: {
    configured: boolean;
  };
}

export interface RouteSummary {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeType: number;
  agencyId: string;
  originStopName: string | null;
  destinationStopName: string | null;
  stopCount: number;
  tripCount: number;
  directionsCount: number;
}

export interface RouteStopItem {
  stopId: string;
  stopName: string;
  stopLat: number;
  stopLon: number;
  stopSequence: number;
}

export interface RouteDirectionDetail {
  directionId: string;
  headsign: string;
  tripCount: number;
  shapeId: string | null;
  shapeSource: 'gtfs_shape' | 'stop_sequence';
  shapePoints: Array<[number, number]>;
  routeDistanceKm: number | null;
  stops: RouteStopItem[];
  sampleDepartures: Array<{
    tripId: string;
    departureTime: string;
    departureDisplay: string;
    serviceTier: string;
  }>;
}

export interface RouteDetail extends RouteSummary {
  directions: RouteDirectionDetail[];
}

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
  ok: boolean;
  routeId: string;
  configured: boolean;
  available: boolean;
  source: 'transitland_v2';
  queryRoute: string;
  match: TransitlandRouteMatch | null;
  fetchedAt: string;
  error: string | null;
}

export interface StopSummary {
  stopId: string;
  stopName: string;
  stopLat: number;
  stopLon: number;
  routesCount: number;
}

export interface StopDeparture {
  tripId: string;
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  tripHeadsign: string;
  serviceTier: string;
  arrivalTime: string;
  departureTime: string;
  departureDisplay: string;
  departureSeconds: number;
  stopSequence: number;
}

export interface VehiclePosition {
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

export interface VehiclesResponse {
  ok: boolean;
  freshness: FeedFreshness;
  feedTimestamp: number | null;
  feedTimestampIso: string | null;
  feedAgeSeconds: number | null;
  feedVersion: string | null;
  fetchedAt: string;
  totalRawEntities: number;
  invalidCoordinatesFiltered: number;
  totalMatched: number;
  returnedCount: number;
  error: string | null;
  vehicles: VehiclePosition[];
}

export interface JourneyResult {
  tripId: string;
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  tripHeadsign: string;
  serviceTier: string;
  boardingStop: {
    stopId: string;
    stopName: string;
    stopLat: number;
    stopLon: number;
    departureTime: string;
    departureDisplay: string;
    stopSequence: number;
  };
  alightingStop: {
    stopId: string;
    stopName: string;
    stopLat: number;
    stopLon: number;
    arrivalTime: string;
    arrivalDisplay: string;
    stopSequence: number;
  };
  durationMinutes: number;
  intermediateStopsCount: number;
  matchType: 'exact_stop_id' | 'same_name_platform';
}

export interface JourneySearchResponse {
  ok: boolean;
  scheduleBasis: string;
  disclaimer: string;
  fromStop: StopSummary;
  toStop: StopSummary;
  date: string;
  usedSameNamePlatforms: boolean;
  totalMatching: number;
  journeys: JourneyResult[];
}
