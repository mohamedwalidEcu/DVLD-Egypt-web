import mongoose from 'mongoose';
import { LICENSE_ISSUE_REASONS } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const licenseSchema = new mongoose.Schema(
  {
    licenseNumber: { type: Number, required: true },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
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
    licenseClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LicenseClass',
      required: true,
    },
    issueDate: { type: Date, required: true },
    expirationDate: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    paidFeesPiasters: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true },
    isDetained: { type: Boolean, default: false },
    issueReason: {
      type: String,
      enum: Object.values(LICENSE_ISSUE_REASONS),
      required: true,
    },
    replacesLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      default: null,
    },
    replacedByLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      default: null,
    },
    deactivation: {
      at: { type: Date, default: null },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reason: {
        type: String,
        enum: ['renewed', 'replaced_lost', 'replaced_damaged', 'administrative'],
        default: null,
      },
    },
    oldLicenseSurrendered: {
      confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      confirmedAt: { type: Date, default: null },
    },
    expiryAlertSentAt: {
      type: Date,
      default: null,
    },
  },
  { optimisticConcurrency: true }
);

licenseSchema.plugin(auditPlugin);
licenseSchema.index({ licenseNumber: 1 }, { unique: true });
licenseSchema.index({ applicationId: 1 }, { unique: true });
licenseSchema.index(
  { driverId: 1, licenseClassId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
licenseSchema.index({ personId: 1, licenseClassId: 1 });
licenseSchema.index({ expirationDate: 1, isActive: 1 });

export const License = mongoose.models.License || mongoose.model('License', licenseSchema);
