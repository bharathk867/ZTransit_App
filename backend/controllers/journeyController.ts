import type { NextFunction, Request, Response } from 'express';
import { gtfsStaticService } from '../services/gtfsStaticService.js';
import {
  getChennaiTodayIsoDate,
  isoDateToGtfsYmd,
  parseGtfsTimeToSeconds,
} from '../utils/gtfsTime.js';
import { parsePositiveInt, sanitizeIdentifier } from '../utils/validators.js';

export async function planJourney(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const fromStopId = sanitizeIdentifier(req.query.from);
    const toStopId = sanitizeIdentifier(req.query.to);

    if (!fromStopId || !toStopId) {
      res.status(400).json({
        ok: false,
        error: 'Both "from" and "to" stopId query parameters are required.',
      });
      return;
    }

    if (fromStopId === toStopId) {
      res.status(400).json({
        ok: false,
        error: 'Origin and destination stops must be different.',
      });
      return;
    }

    const isoDate =
      typeof req.query.date === 'string' && req.query.date.trim()
        ? req.query.date.trim()
        : getChennaiTodayIsoDate();

    if (!isoDateToGtfsYmd(isoDate)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid date parameter. Expected YYYY-MM-DD.',
      });
      return;
    }

    let afterTimeSec: number | undefined;
    if (typeof req.query.afterTime === 'string' && req.query.afterTime.trim()) {
      const parsed = parseGtfsTimeToSeconds(req.query.afterTime.trim());
      if (parsed < 0) {
        res.status(400).json({
          ok: false,
          error: 'Invalid afterTime parameter. Expected HH:MM or HH:MM:SS.',
        });
        return;
      }
      afterTimeSec = parsed;
    }

    const limit = parsePositiveInt(req.query.limit, 60, 1, 200);
    const includeSameNamePlatforms = req.query.exactOnly !== 'true';

    const result = await gtfsStaticService.planJourney({
      fromStopId,
      toStopId,
      isoDate,
      afterTimeSec,
      limit,
      includeSameNamePlatforms,
    });

    if (result.error === 'UNKNOWN_STOP') {
      res.status(404).json({
        ok: false,
        error: !result.fromStop
          ? `Origin stop "${fromStopId}" was not found.`
          : `Destination stop "${toStopId}" was not found.`,
      });
      return;
    }

    res.json({
      ok: true,
      scheduleBasis: 'GTFS_STATIC_TIMETABLE',
      disclaimer:
        'Results are calculated from published GTFS static schedules and active service calendars, not live traffic predictions.',
      fromStop: result.fromStop,
      toStop: result.toStop,
      date: result.date,
      usedSameNamePlatforms: result.usedSameNamePlatforms,
      totalMatching: result.totalMatching,
      journeys: result.journeys,
    });
  } catch (err) {
    next(err);
  }
}
