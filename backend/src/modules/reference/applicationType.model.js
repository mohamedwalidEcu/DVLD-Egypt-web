import mongoose from 'mongoose';
import { APPLICATION_TYPE_CODES, DOCUMENT_TYPES } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const applicationTypeSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    enum: Object.values(APPLICATION_TYPE_CODES),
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
  isOnlineEnabled: {
    type: Boolean,
    default: true,
  },
  requiredDocuments: {
    type: [
      {
        type: String,
        enum: Object.values(DOCUMENT_TYPES),
      },
    ],
    default: [],
  },
  displayOrder: {
    type: Number,
    required: true,
  },
});

applicationTypeSchema.plugin(auditPlugin);
applicationTypeSchema.index({ code: 1 }, { unique: true });

export const ApplicationType =
  mongoose.models.ApplicationType || mongoose.model('ApplicationType', applicationTypeSchema);
