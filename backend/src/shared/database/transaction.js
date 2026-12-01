import mongoose from 'mongoose';
import { detectTransactionSupport, isTransactionSupported } from '../../config/database.js';

/**
 * Runs an atomic multi-document transaction using snapshot read concern
 * and majority write concern when connected to a MongoDB Replica Set / Atlas.
 * On a local standalone MongoDB service, runs directly without a transaction session
 * so developers can start the backend immediately with `node server.js`.
 */
export async function withTransaction(work) {
  let supported = isTransactionSupported();
  if (!supported && mongoose.connection.readyState === 1) {
    supported = await detectTransactionSupport();
  }

  if (!supported) {
    return work(null);
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(
      async () => {
        result = await work(session);
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      }
    );
    return result;
  } finally {
    await session.endSession();
  }
}
