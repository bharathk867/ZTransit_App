import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { apiRouter } from './routes/apiRoutes.js';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  const rawCors = process.env.CORS_ORIGIN?.trim();
  const allowedOrigins = rawCors
    ? rawCors
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    : [];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      methods: ['GET', 'OPTIONS'],
    })
  );

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  app.use('/api', apiRouter);

  // Explicit JSON 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: 'API endpoint not found',
    });
  });

  // Safe error handler that never leaks internal stack traces or env vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      err instanceof Error && status < 500
        ? err.message
        : 'An unexpected error occurred while processing transport data.';
    console.error('[API Error]', err instanceof Error ? err.message : err);
    res.status(status).json({
      ok: false,
      error: message,
    });
  });

  return app;
}
