import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const settingSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    trim: true,
  },
  value: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  description: {
    ar: { type: String, required: true, trim: true },
    en: { type: String, required: true, trim: true },
  },
});

settingSchema.plugin(auditPlugin);
settingSchema.index({ key: 1 }, { unique: true });

export const Setting = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
