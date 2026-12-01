import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const driverSchema = new mongoose.Schema({
  driverNumber: {
    type: Number,
    required: true,
  },
  personId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Person',
    required: true,
  },
  createdByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
});

driverSchema.plugin(auditPlugin);

driverSchema.index({ driverNumber: 1 }, { unique: true });
driverSchema.index({ personId: 1 }, { unique: true });

export const Driver = mongoose.models.Driver || mongoose.model('Driver', driverSchema);
