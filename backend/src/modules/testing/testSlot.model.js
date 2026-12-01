import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const testSlotSchema = new mongoose.Schema(
  {
    testTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestType',
      required: true,
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: 'Cairo Central Traffic Unit',
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
    },
    bookedCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    allowCitizenBooking: {
      type: Boolean,
      default: true,
    },
  },
  { optimisticConcurrency: true }
);

testSlotSchema.plugin(auditPlugin);

testSlotSchema.index({ testTypeId: 1, startsAt: 1, location: 1 }, { unique: true });
testSlotSchema.index({ testTypeId: 1, startsAt: 1, isActive: 1 });

export const TestSlot =
  mongoose.models.TestSlot || mongoose.model('TestSlot', testSlotSchema);
