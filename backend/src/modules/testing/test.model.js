import mongoose from 'mongoose';
import { TEST_RESULTS } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const testSchema = new mongoose.Schema(
  {
    testNumber: {
      type: Number,
      required: true,
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestAppointment',
      required: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      required: true,
    },
    testTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestType',
      required: true,
    },
    result: {
      type: String,
      enum: Object.values(TEST_RESULTS),
      required: true,
    },
    score: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    conductedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    correction: {
      previousResult: { type: String, enum: Object.values(TEST_RESULTS) },
      previousScore: { type: Number, min: 0, max: 100, default: null },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      at: { type: Date },
      reason: { type: String, trim: true, maxlength: 300 },
    },
  },
  { optimisticConcurrency: true }
);

testSchema.plugin(auditPlugin);

testSchema.index({ testNumber: 1 }, { unique: true });
testSchema.index({ appointmentId: 1 }, { unique: true });
testSchema.index({ applicationId: 1, testTypeId: 1, result: 1 });

export const Test = mongoose.models.Test || mongoose.model('Test', testSchema);
