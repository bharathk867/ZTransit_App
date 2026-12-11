import type { Request, Response } from 'express';
import { gtfsStaticService } from '../services/gtfsStaticService.js';
import { realtimeService } from '../services/realtimeService.js';
import { transitlandService } from '../services/transitlandService.js';
import {
  parsePositiveInt,
  sanitizeIdentifier,
  sanitizeSearchQuery,
} from '../utils/validators.js';

export async function getTransportStatus(_req: Request, res: Response): Promise<void> {
  const [realtime, gtfs] = await Promise.all([
    realtimeService.getFeedStatus(),
    Promise.resolve(gtfsStaticService.getStatus()),
  ]);

  res.json({
    ok: true,
    realtime,
    gtfsStatic: gtfs,
    transitland: {
      configured: transitlandService.isConfigured(),
    },
  });
}

export async function getTransportVehicles(req: Request, res: Response): Promise<void> {
  const routeIdFilter = sanitizeIdentifier(req.query.routeId);
  const searchFilter = sanitizeSearchQuery(req.query.q ?? req.query.search).toLowerCase();
  const onTripOnly = req.query.onTripOnly === 'true';
  const limit = parsePositiveInt(req.query.limit, 1500, 1, 5000);

  const feed = await realtimeService.getVehiclePositions();

  let filtered = feed.vehicles;
  if (onTripOnly) {
    filtered = filtered.filter((v) => v.tripId !== null && v.routeId !== null);
  }
  if (routeIdFilter) {
    const target = routeIdFilter.toUpperCase();
    filtered = filtered.filter(
      (v) =>
        v.routeId?.toUpperCase() === target ||
        v.routeShortName?.toUpperCase() === target
    );
  }
  if (searchFilter) {
    filtered = filtered.filter(
      (v) =>
        v.id.toLowerCase().includes(searchFilter) ||
        v.vehicleLabel.toLowerCase().includes(searchFilter) ||
        (v.routeShortName && v.routeShortName.toLowerCase().includes(searchFilter)) ||
        (v.routeLongName && v.routeLongName.toLowerCase().includes(searchFilter)) ||
        (v.stopName && v.stopName.toLowerCase().includes(searchFilter))
    );
  }

  const totalMatched = filtered.length;
  const vehicles = filtered.slice(0, limit);

  const statusCode = feed.freshness === 'UNAVAILABLE' ? 503 : 200;
  res.status(statusCode).json({
    ok: feed.freshness !== 'UNAVAILABLE',
    freshness: feed.freshness,
    feedTimestamp: feed.feedTimestamp,
    feedTimestampIso: feed.feedTimestampIso,
    feedAgeSeconds: feed.feedAgeSeconds,
    feedVersion: feed.feedVersion,
    fetchedAt: feed.fetchedAt,
    totalRawEntities: feed.totalRawEntities,
    invalidCoordinatesFiltered: feed.invalidCoordinatesFiltered,
    totalMatched,
    returnedCount: vehicles.length,
    error: feed.error,
    vehicles,
  });
}

export async function getTransportTripUpdates(
  req: Request,
  res: Response
): Promise<void> {
  const routeIdFilter = sanitizeIdentifier(req.query.routeId);
  const tripIdFilter = sanitizeIdentifier(req.query.tripId);
  const limit = parsePositiveInt(req.query.limit, 100, 1, 1000);

  const feed = await realtimeService.getTripUpdates();

  let filtered = feed.tripUpdates;
  if (routeIdFilter) {
    const target = routeIdFilter.toUpperCase();
    filtered = filtered.filter(
      (tu) =>
        tu.routeId?.toUpperCase() === target ||
        tu.routeShortName?.toUpperCase() === target
    );
  }
  if (tripIdFilter) {
    filtered = filtered.filter((tu) => tu.tripId === tripIdFilter);
  }

  const statusCode = feed.freshness === 'UNAVAILABLE' ? 503 : 200;
  res.status(statusCode).json({
    ok: feed.freshness !== 'UNAVAILABLE',
    freshness: feed.freshness,
    feedTimestamp: feed.feedTimestamp,
    feedTimestampIso: feed.feedTimestampIso,
    feedAgeSeconds: feed.feedAgeSeconds,
    feedVersion: feed.feedVersion,
    fetchedAt: feed.fetchedAt,
    totalMatched: filtered.length,
    returnedCount: Math.min(filtered.length, limit),
    error: feed.error,
    tripUpdates: filtered.slice(0, limit),
  });
}
