import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const countrySchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    minlength: 2,
    maxlength: 2,
  },
  name: {
    ar: { type: String, required: true, trim: true },
    en: { type: String, required: true, trim: true },
  },
  isActive: {
    type: Boolean,
    default: true,
  },
});

countrySchema.plugin(auditPlugin);
countrySchema.index({ code: 1 }, { unique: true });

export const Country = mongoose.models.Country || mongoose.model('Country', countrySchema);
