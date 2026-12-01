import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const licenseClassSchema = new mongoose.Schema({
  code: {
    type: Number,
    required: true,
    min: 1,
    max: 7,
  },
  name: {
    ar: { type: String, required: true, trim: true },
    en: { type: String, required: true, trim: true },
  },
  description: {
    ar: { type: String, required: true, trim: true },
    en: { type: String, required: true, trim: true },
  },
  minimumAge: {
    type: Number,
    required: true,
    min: 16,
    max: 80,
  },
  validityYears: {
    type: Number,
    required: true,
    min: 1,
    max: 20,
  },
  feePiasters: {
    type: Number,
    required: true,
    min: 0,
  },
  isInternationalEligible: {
    type: Boolean,
    default: false,
  },
  displayOrder: {
    type: Number,
    required: true,
  },
});

licenseClassSchema.plugin(auditPlugin);
licenseClassSchema.index({ code: 1 }, { unique: true });

export const LicenseClass =
  mongoose.models.LicenseClass || mongoose.model('LicenseClass', licenseClassSchema);
