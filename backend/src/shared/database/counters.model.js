import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  {
    versionKey: false,
  }
);

export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

/**
 * Atomically increments and returns the next sequential human-readable number
 * for entities like personNumber, applicationNumber, licenseNumber, etc.
 */
export async function getNextSequence(sequenceName, session = null, startAt = 1000) {
  // Ensure the counter starts cleanly at startAt - 1 if it does not exist yet
  await Counter.updateOne(
    { _id: sequenceName },
    { $setOnInsert: { seq: startAt - 1 } },
    { upsert: true, session }
  );

  const updated = await Counter.findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { seq: 1 } },
    { new: true, session }
  );

  return updated.seq;
}
