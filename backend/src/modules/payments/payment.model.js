import mongoose from 'mongoose';
import {
  PAYMENT_METHODS,
  PAYMENT_PROVIDERS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUS,
} from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const paymentItemSchema = new mongoose.Schema(
  {
    purpose: {
      type: String,
      enum: Object.values(PAYMENT_PURPOSES),
      required: true,
    },
    target: {
      kind: {
        type: String,
        enum: ['application', 'testAppointment', 'license', 'detention'],
        required: true,
      },
      id: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
      },
    },
    amountPiasters: {
      type: Number,
      required: true,
      min: 1,
    },
    description: {
      ar: { type: String, required: true, trim: true },
      en: { type: String, required: true, trim: true },
    },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    paymentNumber: {
      type: Number,
      required: true,
    },
    payerPersonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      required: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    items: {
      type: [paymentItemSchema],
      validate: [(v) => Array.isArray(v) && v.length >= 1 && v.length <= 3, '1-3 items required'],
    },
    amountPiasters: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      enum: ['EGP'],
      default: 'EGP',
      required: true,
    },
    method: {
      type: String,
      enum: Object.values(PAYMENT_METHODS),
      required: true,
    },
    provider: {
      type: String,
      enum: Object.values(PAYMENT_PROVIDERS),
      required: true,
    },
    providerReference: {
      type: String,
      default: undefined,
    },
    status: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.PENDING,
      required: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    refund: {
      at: { type: Date, default: null },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reason: { type: String, trim: true, maxlength: 300, default: null },
      providerReference: { type: String, default: null },
    },
  },
  { optimisticConcurrency: true }
);

paymentSchema.plugin(auditPlugin);

paymentSchema.index({ paymentNumber: 1 }, { unique: true });
paymentSchema.index({ idempotencyKey: 1 }, { unique: true });
paymentSchema.index({ providerReference: 1 }, { unique: true, sparse: true });
paymentSchema.index({ applicationId: 1 });
paymentSchema.index({ 'items.target.id': 1, status: 1 });
paymentSchema.index({ status: 1, expiresAt: 1 });

export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
