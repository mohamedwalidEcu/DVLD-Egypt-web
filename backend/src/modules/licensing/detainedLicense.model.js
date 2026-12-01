import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const detainedLicenseSchema = new mongoose.Schema(
  {
    detentionNumber: {
      type: Number,
      required: true,
    },
    licenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      required: true,
    },
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      required: true,
    },
    detainDate: {
      type: Date,
      required: true,
    },
    fineFeesPiasters: {
      type: Number,
      required: true,
      min: 1,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    reasonCode: {
      type: String,
      enum: ['traffic_violation', 'court_order', 'medical_hold', 'administrative', 'other'],
      default: 'traffic_violation',
    },
    detainedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isReleased: {
      type: Boolean,
      default: false,
      required: true,
    },
    releaseDate: {
      type: Date,
      default: null,
    },
    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    releaseApplicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      default: null,
    },
    finePaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
  },
  { optimisticConcurrency: true }
);

detainedLicenseSchema.plugin(auditPlugin);

detainedLicenseSchema.index({ detentionNumber: 1 }, { unique: true });
detainedLicenseSchema.index(
  { licenseId: 1 },
  { unique: true, partialFilterExpression: { isReleased: false } }
);
detainedLicenseSchema.index({ personId: 1, isReleased: 1 });

export const DetainedLicense =
  mongoose.models.DetainedLicense || mongoose.model('DetainedLicense', detainedLicenseSchema);
