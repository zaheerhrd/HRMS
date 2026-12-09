import 'dotenv/config';
import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import https from 'https';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import { apiRouter } from './src/server/routes.ts';
import { authRouter } from './src/server/routes/authRoutes.ts';
import { requireAuth } from './src/middleware/auth.ts';
import { sanitizeEmptyStrings } from './src/middleware/sanitizeEmptyStrings.ts';
import { initializeDatabase } from './src/db/init.ts';
import { authLoginLimiter, syncBatchLimiter, generalApiLimiter } from './src/middleware/rateLimiter.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Global process safety handlers to prevent dev server crashes
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[CRITICAL] Unhandled rejection at:', promise, 'reason:', reason);
});

async function startServer() {
  const app = express();
  
  // Dev server must run on port 3000 (port 8080 is reserved for the reverse proxy)
  const portArgIdx = process.argv.indexOf('--port');
  const portFromArg = portArgIdx !== -1 && process.argv[portArgIdx + 1] ? Number(process.argv[portArgIdx + 1]) : null;
  const PORT = portFromArg || 3000;

  // JSON and URL-encoded request body parser with suitable 25MB limit for bulk data uploads
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Global Empty-String & UUID Sanitizer
  app.use(sanitizeEmptyStrings());

  // Cookie parser for secure HttpOnly session tokens
  app.use(cookieParser());

  // Public Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Apply API Rate Limiting to protect endpoints from abuse
  app.use('/api/auth/login', authLoginLimiter);
  app.use('/api/attendance/devices/sync-batch', syncBatchLimiter);
  app.use('/api', generalApiLimiter);

  // Public & Session Authentication Endpoints (/api/auth/login, /api/auth/logout, /api/auth/me)
  app.use('/api/auth', authRouter);

  // Protected HRMS Business APIs: Strictly require authenticated active session
  // (Biometric desktop synchronizers endpoint /api/attendance/devices/sync-batch is whitelisted in requireAuth)
  app.use('/api', requireAuth, apiRouter);

  // 404 handler for unknown API routes so they return JSON rather than SPA index.html
  app.all(['/api', '/api/*'], (req, res) => {
    res.status(404).json({ error: `API route ${req.method} ${req.originalUrl} not found` });
  });

  // Global API error-handling middleware
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      console.error('[Server API Error]', err);
      res.status(500).json({ error: err?.message || 'Internal Server Error' });
      return;
    }
    next(err);
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production static file serving
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  // Start listening on port 3000 immediately to satisfy dev server health checks
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HRMS Application server running on http://0.0.0.0:${PORT}`);

    // Launch HTTPS listener if valid certificates are present in certs/
    const certFile = path.resolve(__dirname, 'certs', 'server.cert');
    const keyFile = path.resolve(__dirname, 'certs', 'server.key');
    if (fs.existsSync(certFile) && fs.existsSync(keyFile)) {
      try {
        const httpsOptions = {
          key: fs.readFileSync(keyFile),
          cert: fs.readFileSync(certFile)
        };
        const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
        https.createServer(httpsOptions, app).listen(HTTPS_PORT, '0.0.0.0', () => {
          console.log(`HRMS Secure TLS server running on https://0.0.0.0:${HTTPS_PORT}`);
        });
      } catch (sslErr: any) {
        console.warn('[HTTPS Notice] Could not start TLS listener:', sslErr.message);
      }
    }

    // Asynchronously verify database tables, seed templates, and start background workers
    (async () => {
      try {
        await initializeDatabase();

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
    })();
  });
}

startServer().catch((err) => {
  console.error('Failed to start HRMS server:', err);
  process.exit(1);
});
