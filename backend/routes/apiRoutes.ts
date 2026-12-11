import { Router } from 'express';
import { getHealth } from '../controllers/healthController.js';
import { planJourney } from '../controllers/journeyController.js';
import {
  getRouteDetail,
  getRouteTransitlandEnrichment,
  listRoutes,
} from '../controllers/routesController.js';
import {
  getStopDetail,
  getStopScheduledTimes,
  listStops,
} from '../controllers/stopsController.js';
import {
  getTransportStatus,
  getTransportTripUpdates,
  getTransportVehicles,
} from '../controllers/transportController.js';

export const apiRouter = Router();

apiRouter.get('/health', getHealth);

apiRouter.get('/transport/status', getTransportStatus);
apiRouter.get('/transport/vehicles', getTransportVehicles);
apiRouter.get('/transport/trip-updates', getTransportTripUpdates);

apiRouter.get('/routes', listRoutes);
apiRouter.get('/routes/:routeId', getRouteDetail);
apiRouter.get('/routes/:routeId/transitland', getRouteTransitlandEnrichment);

apiRouter.get('/stops', listStops);
apiRouter.get('/stops/:stopId', getStopDetail);
apiRouter.get('/stops/:stopId/times', getStopScheduledTimes);

apiRouter.get('/journey', planJourney);
