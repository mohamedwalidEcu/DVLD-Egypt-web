import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { logger } from '../../src/config/logger.js';
import { runAllSeeds } from '../../src/seeds/index.js';
import { startTestReplicaSet } from '../helpers/mongoReplicaTestHarness.js';

let replica;
let server;

async function bootE2e() {
  replica = await startTestReplicaSet();
  await runAllSeeds();

  const app = createApp();
  server = app.listen(env.PORT, '127.0.0.1', () => {
    logger.info({ port: env.PORT }, 'DVLD E2E backend ready');
  });
}

async function shutdown() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (replica) {
    await replica.stop();
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

bootE2e().catch((err) => {
  console.error('Failed to boot E2E backend:', err);
  process.exit(1);
});
