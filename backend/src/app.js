import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import pinoHttp from 'pino-http';
import { corsOptions } from './config/cors.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { mountSwaggerDocs } from './docs/swagger.js';
import { seedDemoAccounts } from './seeds/demoAccounts.seed.js';
import { runPhase1Seeds } from './seeds/index.js';
import { applicationsRoutes } from './modules/applications/applications.routes.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { documentsRoutes } from './modules/documents/documents.routes.js';
import { filesRoutes } from './modules/files/files.routes.js';
import { licensingRoutes } from './modules/licensing/licenses.routes.js';
import { meRoutes } from './modules/me/me.routes.js';
import { newsRoutes } from './modules/news/news.routes.js';
import { paymentsRoutes } from './modules/payments/payments.routes.js';
import { peopleRoutes } from './modules/people/people.routes.js';
import { handleHealthCheck, publicRoutes } from './modules/public/public.routes.js';
import { referenceRoutes } from './modules/reference/reference.routes.js';
import { roleRoutes } from './modules/roles/role.routes.js';
import { appointmentsRoutes } from './modules/testing/appointments.routes.js';
import { slotsRoutes } from './modules/testing/slots.routes.js';
import { testsRoutes } from './modules/testing/tests.routes.js';
import { userRoutes } from './modules/users/user.routes.js';
import { errorHandler, notFoundHandler } from './shared/middleware/errorHandler.js';
import { defaultApiLimiter } from './shared/middleware/rateLimiter.js';
import { requestIdMiddleware } from './shared/middleware/requestId.js';
import { sanitizeMiddleware } from './shared/middleware/sanitize.js';

/**
 * Builds and returns the Express application without binding a TCP port,
 * making it directly testable with Supertest.
 */
export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      customProps: (req) => ({ requestId: req.requestId }),
    })
  );

  const apiHelmet = helmet({
    frameguard: { action: 'deny' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  const docsHelmet = helmet({
    contentSecurityPolicy: false,
    frameguard: { action: 'deny' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  app.use((req, res, next) =>
    req.path.startsWith('/api/docs') ? docsHelmet(req, res, next) : apiHelmet(req, res, next)
  );
  app.use(cors(corsOptions));
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use(sanitizeMiddleware);

  // Root status & Health + Interactive Swagger UI
  app.get('/', (_req, res) =>
    res.status(200).json({
      success: true,
      data: {
        service: 'DVLD Egypt REST API',
        health: '/api/health',
        docs: '/api/docs',
        apiBase: '/api/v1',
      },
    })
  );
  app.get('/api/health', handleHealthCheck);
  mountSwaggerDocs(app);

  // API Routes
  app.use('/api/v1', defaultApiLimiter);
  app.use('/api/v1', publicRoutes);
  app.use('/api/v1', filesRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/me', meRoutes);
  app.use('/api/v1/people', peopleRoutes);
  app.use('/api/v1/applications', applicationsRoutes);
  app.use('/api/v1/payments', paymentsRoutes);
  app.use('/api/v1/test-slots', slotsRoutes);
  app.use('/api/v1/test-appointments', appointmentsRoutes);
  app.use('/api/v1/tests', testsRoutes);
  app.use('/api/v1', licensingRoutes);
  app.use('/api/v1/documents', documentsRoutes);
  app.use('/api/v1/news', newsRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1', roleRoutes);
  app.use('/api/v1', referenceRoutes);
  app.use('/api/v1/audit-logs', auditRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

let serverlessApp = null;
let bootstrapPromise = null;

async function ensureServerlessReady() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await connectDatabase();
      await runPhase1Seeds();
      if (env.SEED_DEMO_ACCOUNTS === 'true') {
        await seedDemoAccounts();
      }
    })().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  } else if (mongoose.connection.readyState !== 1) {
    await connectDatabase();
  }
  return bootstrapPromise;
}

/**
 * Default Vercel Serverless / Express handler with lazy DB connection and idempotent seeding.
 */
export default async function vercelHandler(req, res) {
  if (!serverlessApp) {
    serverlessApp = createApp();
  }
  try {
    await ensureServerlessReady();
  } catch (err) {
    logger.error({ err }, 'Serverless initialization failed');
    if (!req.url?.startsWith('/api/health') && !req.url?.startsWith('/api/v1/health')) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Database connection is currently unavailable',
        },
      });
    }
  }
  return serverlessApp(req, res);
}
