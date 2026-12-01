import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
  {
    actorUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorAccountType: {
      type: String,
      enum: ['citizen', 'staff', 'system'],
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    summary: {
      ar: { type: String, default: '' },
      en: { type: String, default: '' },
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    ip: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
    requestId: {
      type: String,
      default: null,
    },
    at: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    versionKey: false,
  }
);

activityLogSchema.index({ entityType: 1, entityId: 1, at: -1 });
activityLogSchema.index({ actorUserId: 1, at: -1 });
activityLogSchema.index({ action: 1, at: -1 });
activityLogSchema.index({ at: -1 });

export const ActivityLog =
  mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema);
