import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { seedCountries } from './countries.seed.js';
import { seedInitialNews } from './news.seed.js';
import { seedReferenceTables } from './referenceTables.seed.js';
import { seedInitialAdmin, seedRoles } from './rolesAndAdmin.seed.js';

export async function runAllSeeds() {
  await seedCountries();
  await seedReferenceTables();
  await seedRoles();
  await seedInitialAdmin();
  await seedInitialNews();
}

// Keep alias for Phase 1 tests
export const runPhase1Seeds = runAllSeeds;

// Allow direct CLI execution via `npm run seed`
const isDirectRun = process.argv[1] && process.argv[1].endsWith('index.js');
if (isDirectRun) {
  connectDatabase()
    .then(() => runAllSeeds())
    .then(() => {
      logger.info('Database seed completed successfully');
      return disconnectDatabase();
    })
    .catch((err) => {
      logger.error({ err }, 'Seed script failed');
      process.exitCode = 1;
      return disconnectDatabase();
    });
}
