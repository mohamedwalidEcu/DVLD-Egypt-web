import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { logger } from '../src/config/logger.js';
import { seedDemoAccounts } from '../src/seeds/demoAccounts.seed.js';
import { runPhase1Seeds } from '../src/seeds/index.js';

const app = createApp();
let bootstrapPromise = null;

async function ensureInitialized() {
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
  }
  return bootstrapPromise;
}

/**
 * Vercel Serverless Function entrypoint wrapping the Express application.
 */
export default async function handler(req, res) {
  try {
    await ensureInitialized();
  } catch (err) {
    logger.error({ err }, 'Serverless initialization failed');
    // Allow /api/health to report 503 degraded status cleanly instead of generic 500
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
  return app(req, res);
}
