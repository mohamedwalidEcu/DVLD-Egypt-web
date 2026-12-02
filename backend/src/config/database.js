import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let isConnected = false;
let transactionsSupported = null;

/**
 * Checks once per connection whether MongoDB supports multi-document transactions
 * (true for Replica Sets, MongoDB Atlas, and mongos; false for local standalone).
 */
export async function detectTransactionSupport() {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }
  return transactionsSupported;
}

export function isTransactionSupported() {
  return Boolean(transactionsSupported);
}

/**
 * Connects Mongoose to MongoDB and detects replica-set transaction support.
 */
export async function connectDatabase(uri = env.MONGODB_URI) {
  if (isConnected && mongoose.connection.readyState === 1) {
    if (transactionsSupported === null) {
      await detectTransactionSupport();
    }
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
  });

  isConnected = true;
  await detectTransactionSupport();

  if (!transactionsSupported && env.NODE_ENV !== 'test') {
    logger.warn(
      'Standalone MongoDB detected — multi-document ACID transactions are bypassed in local dev. Use a Replica Set or Atlas in production.'
    );
  }

  logger.info(
    { dbName: mongoose.connection.name, transactions: transactionsSupported },
    'Connected to MongoDB'
  );
  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
    transactionsSupported = null;
    logger.info('Disconnected from MongoDB');
  }
}

export async function pingDatabase() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  try {
    await mongoose.connection.db.command({ ping: 1 });
    return true;
  } catch (err) {
    logger.warn({ err }, 'Database ping check failed');
    return false;
  }
}
