import fsp from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { seedDemoAccounts } from './demoAccounts.seed.js';
import { runAllSeeds } from './index.js';

const BACKEND_ROOT = path.resolve(import.meta.dirname, '../../');

async function cleanLocalStorageDir() {
  const configured = process.env.UPLOAD_DIR || env.UPLOAD_DIR;
  const storageDir = path.isAbsolute(configured)
    ? configured
    : path.resolve(BACKEND_ROOT, configured);

  try {
    const entries = await fsp.readdir(storageDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === '.gitkeep') continue;
      await fsp.rm(path.join(storageDir, entry.name), { recursive: true, force: true });
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
}

/**
 * Drops all experimental/transactional data and rebuilds a spotless database
 * containing only reference catalogs, published launch news, and demo accounts.
 */
async function resetToCleanDemoState() {
  await connectDatabase();

  const dbName = mongoose.connection.name;
  await mongoose.connection.db.dropDatabase();
  logger.info({ dbName }, 'Dropped database for clean demo reset');

  await cleanLocalStorageDir();
  await runAllSeeds();
  await seedDemoAccounts();

  logger.info('Clean demo database initialized (reference tables + initial news + 3 demo accounts)');
}

resetToCleanDemoState()
  .then(() => disconnectDatabase())
  .catch((err) => {
    logger.error({ err }, 'Failed to reset database to clean demo state');
    process.exitCode = 1;
    return disconnectDatabase();
  });
