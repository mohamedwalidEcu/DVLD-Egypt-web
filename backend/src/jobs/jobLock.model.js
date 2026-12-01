import mongoose from 'mongoose';
import { getNow } from '../shared/utils/cairoClock.js';

const jobLockSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    lockedUntil: { type: Date, required: true },
    lastRunAt: { type: Date, default: null },
  },
  { versionKey: false }
);

export const JobLock = mongoose.models.JobLock || mongoose.model('JobLock', jobLockSchema);

/**
 * Acquires an atomic MongoDB lease so multiple server replicas never execute the same cron tick simultaneously.
 */
export async function runWithJobLock(jobName, ttlMs, handler) {
  const now = getNow();
  const lockUntil = new Date(now.getTime() + ttlMs);

  const acquired = await JobLock.findOneAndUpdate(
    {
      _id: jobName,
      $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: { $exists: false } }],
    },
    {
      $set: {
        lockedUntil: lockUntil,
        lastRunAt: now,
      },
    },
    { upsert: true, new: true }
  ).catch((err) => {
    // E11000 duplicate key means another worker acquired the initial lock concurrently
    if (err?.code === 11000) return null;
    throw err;
  });

  if (!acquired) {
    return { skipped: true };
  }

  try {
    return await handler();
  } finally {
    await JobLock.updateOne(
      { _id: jobName },
      { $set: { lockedUntil: getNow() } }
    ).catch(() => {});
  }
}
