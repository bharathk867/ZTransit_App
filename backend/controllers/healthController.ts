import type { Request, Response } from 'express';
import { gtfsStaticService } from '../services/gtfsStaticService.js';

export function getHealth(_req: Request, res: Response): void {
  const gtfs = gtfsStaticService.getStatus();
  res.json({
    ok: true,
    service: 'ZTransit API',
    timestamp: new Date().toISOString(),
    gtfsStatic: {
      loaded: gtfs.loaded,
      loading: gtfs.loading,
      loadedAt: gtfs.loadedAt,
      stats: gtfs.stats,
    },
  });
}
