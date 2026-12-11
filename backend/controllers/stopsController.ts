import type { NextFunction, Request, Response } from 'express';
import { gtfsStaticService } from '../services/gtfsStaticService.js';
import {
  getChennaiNowSeconds,
  getChennaiTodayIsoDate,
  isoDateToGtfsYmd,
  parseGtfsTimeToSeconds,
} from '../utils/gtfsTime.js';
import {
  parsePositiveInt,
  sanitizeIdentifier,
  sanitizeSearchQuery,
} from '../utils/validators.js';

export async function listStops(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = sanitizeSearchQuery(req.query.q);
    const limit = parsePositiveInt(req.query.limit, 40, 1, 200);
    const offset = parsePositiveInt(req.query.offset, 0, 0, 20000);

    const result = await gtfsStaticService.searchStops(q, limit, offset);
    res.json({
      ok: true,
      query: q,
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getStopDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const stopId = sanitizeIdentifier(req.params.stopId);
    if (!stopId) {
      res.status(400).json({
        ok: false,
        error: 'Invalid stopId parameter',
      });
      return;
    }

    const detail = await gtfsStaticService.getStopById(stopId);
    if (!detail) {
      res.status(404).json({
        ok: false,
        error: `Stop "${stopId}" not found in GTFS dataset`,
      });
      return;
    }

    res.json({
      ok: true,
      ...detail,
    });
  } catch (err) {
    next(err);
  }
}

export async function getStopScheduledTimes(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const stopId = sanitizeIdentifier(req.params.stopId);
    if (!stopId) {
      res.status(400).json({
        ok: false,
        error: 'Invalid stopId parameter',
      });
      return;
    }

    const rawDate =
      typeof req.query.date === 'string' && req.query.date.trim()
        ? req.query.date.trim()
        : getChennaiTodayIsoDate();

    if (!isoDateToGtfsYmd(rawDate)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid date format. Expected YYYY-MM-DD.',
      });
      return;
    }

    let fromTimeSec: number | undefined;
    if (typeof req.query.fromTime === 'string' && req.query.fromTime.trim()) {
      const parsed = parseGtfsTimeToSeconds(req.query.fromTime.trim());
      if (parsed < 0) {
        res.status(400).json({
          ok: false,
          error: 'Invalid fromTime parameter. Expected HH:MM or HH:MM:SS.',
        });
        return;
      }
      fromTimeSec = parsed;
    } else if (req.query.upcoming === 'true') {
      fromTimeSec = getChennaiNowSeconds();
    }

    const routeId = sanitizeIdentifier(req.query.routeId) || undefined;
    const limit = parsePositiveInt(req.query.limit, 100, 1, 500);

    const data = await gtfsStaticService.getStopTimes(stopId, {
      isoDate: rawDate,
      routeId,
      fromTimeSec,
      limit,
    });

    if (!data) {
      res.status(404).json({
        ok: false,
        error: `Stop "${stopId}" not found in GTFS dataset`,
      });
      return;
    }

    res.json({
      ok: true,
      scheduleType: 'GTFS_STATIC_TIMETABLE',
      ...data,
    });
  } catch (err) {
    next(err);
  }
}
