import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import https from 'https';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Global process safety handlers to prevent dev server crashes
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[CRITICAL] Unhandled rejection at:', promise, 'reason:', reason);
});

async function mountApiRoutes(apiApp: express.Express): Promise<void> {
  const [
    { default: cookieParser },
    { apiRouter },
    { authRouter },
    { requireAuth },
    { sanitizeEmptyStrings },
    { apiNoCache },
    { authLoginLimiter, syncBatchLimiter, generalApiLimiter },
  ] = await Promise.all([
    import('cookie-parser'),
    import('./src/server/routes.ts'),
    import('./src/server/routes/authRoutes.ts'),
    import('./src/middleware/auth.ts'),
    import('./src/middleware/sanitizeEmptyStrings.ts'),
    import('./src/middleware/noCache.ts'),
    import('./src/middleware/rateLimiter.ts'),
  ]);

  // JSON and URL-encoded request body parser with suitable 25MB limit for bulk data uploads
  apiApp.use(express.json({ limit: '25mb' }));
  apiApp.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Global Empty-String & UUID Sanitizer
  apiApp.use(sanitizeEmptyStrings());

  // Cookie parser for secure HttpOnly session tokens
  apiApp.use(cookieParser());

  // Prevent browser/proxy caching and 304 Not Modified responses on all /api routes
  apiApp.use('/api', apiNoCache());

  // Public Health check endpoint
  apiApp.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Apply API Rate Limiting to protect endpoints from abuse
  apiApp.use('/api/auth/login', authLoginLimiter);
  apiApp.use('/api/attendance/devices/sync-batch', syncBatchLimiter);
  apiApp.use('/api', generalApiLimiter);

  // Public & Session Authentication Endpoints (/api/auth/login, /api/auth/logout, /api/auth/me)
  apiApp.use('/api/auth', authRouter);

  // Protected HRMS Business APIs: Strictly require authenticated active session
  // (Biometric desktop synchronizers endpoint /api/attendance/devices/sync-batch is whitelisted in requireAuth)
  apiApp.use('/api', requireAuth, apiRouter);

  // 404 handler for unknown API routes so they return JSON rather than SPA index.html
  apiApp.all(['/api', '/api/*'], (req, res) => {
    res.status(404).json({ error: `API route ${req.method} ${req.originalUrl} not found` });
  });

  // Global API error-handling middleware
  apiApp.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      const msg = String(err?.message || '');
      if (
        err?.code === 'ECONNREFUSED' ||
        err?.code === 'ENOTFOUND' ||
        err?.code === 'ETIMEDOUT' ||
        msg.includes('ECONNREFUSED')
      ) {
        console.warn('[AI Studio] Database offline — returning 503');
        res.status(503).json({ error: 'Service temporarily unavailable (database offline)' });
        return;
      }
      console.error('[Server API Error]', err);
      res.status(500).json({ error: err?.message || 'Internal Server Error' });
      return;
    }
    next(err);
  });
}

async function mountFrontend(
  frontendApp: express.Express,
  httpServer: ReturnType<express.Express['listen']>
): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    frontendApp.use(vite.middlewares);
  } else {
    // Production static file serving
    frontendApp.use(express.static(path.resolve(__dirname, 'dist')));
    frontendApp.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }
}

async function initializeBackgroundDatabase(): Promise<void> {
  try {
    const { initializeDatabase } = await import('./src/db/init.ts');
    const dbStatus = await initializeDatabase();
    if (!dbStatus?.connected) {
      console.warn('[Startup] Running without active PostgreSQL database. Provision Cloud SQL to enable full persistence.');
      return;
    }

    const { AdminSecurityService } = await import('./src/server/services/adminSecurityService.ts');
    await AdminSecurityService.seedSecurityFoundation();

    if (process.env.ADMIN_PASSWORD || process.env.ADMIN_INITIAL_PASSWORD) {
      const { bootstrapAdmin } = await import('./src/server/scripts/bootstrapAdmin.ts');
      await bootstrapAdmin();
    }

    const { NotificationService } = await import('./src/server/services/notificationService.ts');
    await NotificationService.seedDefaultTemplates();

    const { DeviceSchedulerService } = await import('./src/server/services/deviceSchedulerService.ts');
    DeviceSchedulerService.start(30);
  } catch (err) {
    console.error('Failed to initialize database in background:', err);
  }
}

async function startServer() {
  const app = express();
  const apiApp = express();
  const frontendApp = express();

  // Trust first reverse proxy so req.secure and client IP resolve accurately behind HTTPS proxies
  app.set('trust proxy', 1);
  apiApp.set('trust proxy', 1);

  // Disable weak ETags so Express never serves 304 Not Modified on dynamic responses
  app.set('etag', false);
  apiApp.set('etag', false);
  frontendApp.set('etag', false);

  // Dev server must run on port 3000 (port 8080 is reserved for the reverse proxy);
  // in production Cloud Run, honor process.env.PORT when provided.
  const portArgIdx = process.argv.indexOf('--port');
  const portFromArg =
    portArgIdx !== -1 && process.argv[portArgIdx + 1] ? Number(process.argv[portArgIdx + 1]) : null;
  const PORT =
    portFromArg ||
    (process.env.NODE_ENV === 'production' && process.env.PORT
      ? Number(process.env.PORT)
      : 3000);

  // Immediate health endpoint so container readiness probes pass instantly
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  let apiResolve!: () => void;
  let apiReject!: (err: unknown) => void;
  const apiReadyPromise = new Promise<void>((resolve, reject) => {
    apiResolve = resolve;
    apiReject = reject;
  });

  let frontendResolve!: () => void;
  let frontendReject!: (err: unknown) => void;
  const frontendReadyPromise = new Promise<void>((resolve, reject) => {
    frontendResolve = resolve;
    frontendReject = reject;
  });

  // Route API requests and frontend SPA requests independently so Vite responds quickly
  app.use((req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      apiReadyPromise.then(
        () => apiApp(req, res, next),
        (err) => next(err)
      );
      return;
    }
    frontendReadyPromise.then(
      () => frontendApp(req, res, next),
      (err) => next(err)
    );
  });

  // Bind port 3000 immediately to satisfy dev server health checks
  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`HRMS Application server running on http://0.0.0.0:${PORT}`);

    // Launch HTTPS listener if valid certificates are present in certs/
    const certFile = path.resolve(__dirname, 'certs', 'server.cert');
    const keyFile = path.resolve(__dirname, 'certs', 'server.key');
    if (fs.existsSync(certFile) && fs.existsSync(keyFile)) {
      try {
        const httpsOptions = {
          key: fs.readFileSync(keyFile),
          cert: fs.readFileSync(certFile),
        };
        const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
        https.createServer(httpsOptions, app).listen(HTTPS_PORT, '0.0.0.0', () => {
          console.log(`HRMS Secure TLS server running on https://0.0.0.0:${HTTPS_PORT}`);
        });
      } catch (sslErr: any) {
        console.warn('[HTTPS Notice] Could not start TLS listener:', sslErr.message);
      }
    }
  });

  // Initialize Vite/frontend and API routes in parallel
  mountFrontend(frontendApp, httpServer)
    .then(() => frontendResolve())
    .catch((err) => {
      frontendReject(err);
      console.error('Failed to mount HRMS frontend/Vite:', err);
      process.exit(1);
    });

  mountApiRoutes(apiApp)
    .then(() => {
      apiResolve();
      void initializeBackgroundDatabase();
    })
    .catch((err) => {
      apiReject(err);
      console.error('Failed to mount HRMS API routes:', err);
      process.exit(1);
    });
}

startServer().catch((err) => {
  console.error('Failed to start HRMS server:', err);
  process.exit(1);
});
