import mongoose from 'mongoose';
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const documentSchema = new mongoose.Schema({
  personId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Person',
    required: true,
  },
  applicationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Application',
    default: null,
  },
  type: {
    type: String,
    enum: Object.values(DOCUMENT_TYPES),
    required: true,
  },
  fileId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'File',
    required: true,
  },
  status: {
    type: String,
    enum: Object.values(DOCUMENT_STATUSES),
    default: DOCUMENT_STATUSES.PENDING_REVIEW,
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  reviewedAt: {
    type: Date,
    default: null,
  },
  rejectionReason: {
    type: String,
    trim: true,
    maxlength: 300,
    default: null,
  },
});

documentSchema.plugin(auditPlugin);
documentSchema.index({ personId: 1, type: 1 });
documentSchema.index({ applicationId: 1 });

export const DocumentRecord =
  mongoose.models.Document || mongoose.model('Document', documentSchema);
