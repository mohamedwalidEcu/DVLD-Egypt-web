import mongoose from 'mongoose';
import { ALL_PERMISSION_KEYS } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const roleSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    match: /^[a-z][a-z0-9_]{1,40}$/,
  },
  name: {
    ar: { type: String, required: true, trim: true },
    en: { type: String, required: true, trim: true },
  },
  description: {
    ar: { type: String, trim: true, default: '' },
    en: { type: String, trim: true, default: '' },
  },
  permissions: {
    type: [
      {
        type: String,
        enum: ALL_PERMISSION_KEYS,
      },
    ],
    default: [],
  },
  isSystem: {
    type: Boolean,
    default: false,
  },
});

roleSchema.plugin(auditPlugin);
roleSchema.index({ code: 1 }, { unique: true });

export const Role = mongoose.models.Role || mongoose.model('Role', roleSchema);
