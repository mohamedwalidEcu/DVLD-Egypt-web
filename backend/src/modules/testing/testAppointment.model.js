import mongoose from 'mongoose';
import { ACCOUNT_TYPES, APPOINTMENT_STATUS } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const rescheduleEntrySchema = new mongoose.Schema(
  {
    fromDate: { type: Date, required: true },
    toDate: { type: Date, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now, required: true },
  },
  { _id: false }
);

const testAppointmentSchema = new mongoose.Schema(
  {
    appointmentNumber: {
      type: Number,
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
    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestSlot',
      default: null,
    },
    appointmentDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(APPOINTMENT_STATUS),
      default: APPOINTMENT_STATUS.PENDING_PAYMENT,
      required: true,
    },
    // Present (true) only while pending_payment or scheduled; $unset otherwise to enforce 1 open appt per (app, testType)
    isOpen: {
      type: Boolean,
      default: undefined,
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    paidFeesPiasters: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    retakeApplicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      default: null,
    },
    attemptNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    reminderSentAt: {
      type: Date,
      default: null,
    },
    bookedByAccountType: {
      type: String,
      enum: Object.values(ACCOUNT_TYPES),
      required: true,
    },
    cancellation: {
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      at: { type: Date, default: null },
      reason: { type: String, trim: true, maxlength: 300, default: null },
    },
    rescheduleHistory: {
      type: [rescheduleEntrySchema],
      default: [],
    },
  },
  { optimisticConcurrency: true }
);

testAppointmentSchema.plugin(auditPlugin);

testAppointmentSchema.index({ appointmentNumber: 1 }, { unique: true });
testAppointmentSchema.index(
  { applicationId: 1, testTypeId: 1, isOpen: 1 },
  { unique: true, partialFilterExpression: { isOpen: true } }
);
testAppointmentSchema.index({ appointmentDate: 1, testTypeId: 1, status: 1 });
testAppointmentSchema.index({ personId: 1, appointmentDate: -1 });
testAppointmentSchema.index({ status: 1, holdExpiresAt: 1 });

export const TestAppointment =
  mongoose.models.TestAppointment || mongoose.model('TestAppointment', testAppointmentSchema);
