import type { NextFunction, Request, Response } from 'express';
import { gtfsStaticService } from '../services/gtfsStaticService.js';
import { transitlandService } from '../services/transitlandService.js';
import {
  parsePositiveInt,
  sanitizeIdentifier,
  sanitizeSearchQuery,
} from '../utils/validators.js';

export async function listRoutes(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = sanitizeSearchQuery(req.query.q);
    const limit = parsePositiveInt(req.query.limit, 40, 1, 200);
    const offset = parsePositiveInt(req.query.offset, 0, 0, 10000);

    const result = await gtfsStaticService.searchRoutes(q, limit, offset);
    res.json({
      ok: true,
      query: q,
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getRouteDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const routeId = sanitizeIdentifier(req.params.routeId);
    if (!routeId) {
      res.status(400).json({
        ok: false,
        error: 'Invalid routeId parameter',
      });
      return;
    }

    const route = await gtfsStaticService.getRouteById(routeId);
    if (!route) {
      res.status(404).json({
        ok: false,
        error: `Route "${routeId}" not found in GTFS dataset`,
      });
      return;
    }

    res.json({
      ok: true,
      route,
    });
  } catch (err) {
    next(err);
  }
}

export async function getRouteTransitlandEnrichment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const routeId = sanitizeIdentifier(req.params.routeId);
    if (!routeId) {
      res.status(400).json({
        ok: false,
        error: 'Invalid routeId parameter',
      });
      return;
    }

    const route = await gtfsStaticService.getRouteById(routeId);
    const queryName = route?.routeShortName ?? routeId;
    const enrichment = await transitlandService.getRouteEnrichment(queryName);

    res.json({
      ok: true,
      routeId,
      ...enrichment,
    });
  } catch (err) {
    next(err);
  }
}
