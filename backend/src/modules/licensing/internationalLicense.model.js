import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const internationalLicenseSchema = new mongoose.Schema(
  {
    internationalLicenseNumber: {
      type: Number,
      required: true,
    },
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
    issuedUsingLocalLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'License',
      required: true,
    },
    issueDate: {
      type: Date,
      required: true,
    },
    expirationDate: {
      type: Date,
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    deactivation: {
      at: { type: Date, default: null },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reason: {
        type: String,
        enum: ['superseded', 'local_license_invalidated', 'administrative'],
        default: null,
      },
    },
  },
  { optimisticConcurrency: true }
);

internationalLicenseSchema.plugin(auditPlugin);

internationalLicenseSchema.index({ internationalLicenseNumber: 1 }, { unique: true });
internationalLicenseSchema.index({ applicationId: 1 }, { unique: true });
internationalLicenseSchema.index(
  { driverId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
internationalLicenseSchema.index({ personId: 1, issueDate: -1 });

export const InternationalLicense =
  mongoose.models.InternationalLicense ||
  mongoose.model('InternationalLicense', internationalLicenseSchema);
