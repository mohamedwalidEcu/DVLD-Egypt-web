import mongoose from 'mongoose';
import { TEST_TYPE_CODES } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const feeOverrideSchema = new mongoose.Schema(
  {
    licenseClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LicenseClass',
      required: true,
    },
    feePiasters: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const testTypeSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    enum: Object.values(TEST_TYPE_CODES),
  },
  sequence: {
    type: Number,
    required: true,
    min: 1,
    max: 3,
  },
  title: {
    ar: { type: String, required: true, trim: true },
    en: { type: String, required: true, trim: true },
  },
  description: {
    ar: { type: String, required: true, trim: true },
    en: { type: String, required: true, trim: true },
  },
  feePiasters: {
    type: Number,
    required: true,
    min: 0,
  },
  feeOverrides: {
    type: [feeOverrideSchema],
    default: [],
  },
  requiresScore: {
    type: Boolean,
    default: false,
  },
  passingScore: {
    type: Number,
    min: 0,
    max: 100,
    default: null,
  },
});

testTypeSchema.plugin(auditPlugin);
testTypeSchema.index({ code: 1 }, { unique: true });

export const TestType =
  mongoose.models.TestType || mongoose.model('TestType', testTypeSchema);
