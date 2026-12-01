import mongoose from 'mongoose';

/**
 * Mongoose plugin that adds standard createdBy / updatedBy actor references
 * and createdAt / updatedAt timestamps to every business collection (OR-32).
 */
export function auditPlugin(schema) {
  schema.add({
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  });

  schema.set('timestamps', true);
}
