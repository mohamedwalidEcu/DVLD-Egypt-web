import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { startBackgroundJobs, stopBackgroundJobs } from './jobs/index.js';
import { seedDemoAccounts } from './seeds/demoAccounts.seed.js';
import { runPhase1Seeds } from './seeds/index.js';

async function startServer() {
  await connectDatabase();
  await runPhase1Seeds();
  if (env.SEED_DEMO_ACCOUNTS === 'true') {
    await seedDemoAccounts();
  }

  startBackgroundJobs();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'DVLD backend server listening');
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down gracefully');
    stopBackgroundJobs();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  logger.fatal({ err }, 'Failed to start DVLD backend server');
  process.exit(1);
});
