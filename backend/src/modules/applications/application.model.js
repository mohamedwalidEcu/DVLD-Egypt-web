import mongoose from 'mongoose';
import {
  APPLICATION_CHANNELS,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
} from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    from: { type: String, default: null },
    to: {
      type: String,
      enum: Object.values(APPLICATION_STATUS),
      required: true,
    },
    at: { type: Date, default: Date.now, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reason: { type: String, trim: true, maxlength: 300, default: null },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    applicationNumber: {
      type: Number,
      required: true,
    },
    applicationTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ApplicationType',
      required: true,
    },
    applicantPersonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      required: true,
    },
    applicationDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(APPLICATION_STATUS),
      default: APPLICATION_STATUS.PENDING_PAYMENT,
      required: true,
    },
    lastStatusDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    channel: {
      type: String,
      enum: Object.values(APPLICATION_CHANNELS),
      required: true,
    },
    fees: {
      applicationFeePiasters: { type: Number, required: true, min: 0 },
      paidApplicationFeePiasters: { type: Number, default: 0, min: 0 },
    },
    // Partial unique key set only while the application is open; $unset upon final status
    activeKey: {
      type: String,
      default: undefined,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    documentIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Document',
        },
      ],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    discriminatorKey: 'type',
    optimisticConcurrency: true,
  }
);

applicationSchema.plugin(auditPlugin);

applicationSchema.index({ applicationNumber: 1 }, { unique: true });
applicationSchema.index(
  { activeKey: 1 },
  { unique: true, partialFilterExpression: { activeKey: { $exists: true } } }
);
applicationSchema.index({ applicantPersonId: 1, createdAt: -1 });
applicationSchema.index({ status: 1, type: 1, createdAt: -1 });

export const Application =
  mongoose.models.Application || mongoose.model('Application', applicationSchema);

function getOrCreateDiscriminator(name, schema) {
  if (Application.discriminators?.[name]) {
    return Application.discriminators[name];
  }
  return Application.discriminator(name, schema);
}

// 1. First-Time Local Driving License (replaces SQL 1:1 LocalDrivingLicenseApplications)
export const NewLocalLicenseApplication = getOrCreateDiscriminator(
  APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE,
  new mongoose.Schema({
    licenseClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LicenseClass',
      required: true,
    },
  })
);

// 2. Test Retake Service (OR-20)
export const RetakeTestApplication = getOrCreateDiscriminator(
  APPLICATION_TYPE_CODES.RETAKE_TEST,
  new mongoose.Schema({
    originalApplicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    failedTestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Test',
      required: true,
    },
    testTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestType',
      required: true,
    },
  })
);

// 3. License Renewal (OR-21)
export const RenewLicenseApplication = getOrCreateDiscriminator(
  APPLICATION_TYPE_CODES.RENEW_LICENSE,
  new mongoose.Schema({
    sourceLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
    licenseClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LicenseClass',
      required: true,
    },
  })
);

// 4. Lost License Replacement (OR-22)
export const ReplaceLostLicenseApplication = getOrCreateDiscriminator(
  APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE,
  new mongoose.Schema({
    sourceLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
  })
);

// 5. Damaged License Replacement (OR-23)
export const ReplaceDamagedLicenseApplication = getOrCreateDiscriminator(
  APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE,
  new mongoose.Schema({
    sourceLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
  })
);

// 6. Release Detained License (OR-24)
export const ReleaseDetainedLicenseApplication = getOrCreateDiscriminator(
  APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE,
  new mongoose.Schema({
    detentionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DetainedLicense',
      required: true,
    },
    sourceLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
  })
);

// 7. International Driving License (OR-25)
export const NewInternationalLicenseApplication = getOrCreateDiscriminator(
  APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE,
  new mongoose.Schema({
    sourceLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
  })
);

export const APPLICATION_DISCRIMINATOR_MODELS = Object.freeze({
  [APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE]: NewLocalLicenseApplication,
  [APPLICATION_TYPE_CODES.RETAKE_TEST]: RetakeTestApplication,
  [APPLICATION_TYPE_CODES.RENEW_LICENSE]: RenewLicenseApplication,
  [APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE]: ReplaceLostLicenseApplication,
  [APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE]: ReplaceDamagedLicenseApplication,
  [APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE]: ReleaseDetainedLicenseApplication,
  [APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE]: NewInternationalLicenseApplication,
});
