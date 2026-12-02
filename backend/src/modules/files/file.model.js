import mongoose from 'mongoose';
import { FILE_PURPOSES } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const fileSchema = new mongoose.Schema({
  storageProvider: {
    type: String,
    enum: ['local', 'cloudinary'],
    default: 'local',
  },
  storageKey: {
    type: String,
    required: true,
    trim: true,
  },
  externalUrl: {
    type: String,
    default: null,
  },
  originalName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 255,
  },
  mimeType: {
    type: String,
    required: true,
    enum: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  },
  sizeBytes: {
    type: Number,
    required: true,
    min: 1,
  },
  sha256: {
    type: String,
    required: true,
  },
  visibility: {
    type: String,
    enum: ['private', 'public'],
    default: 'private',
  },
  purpose: {
    type: String,
    enum: Object.values(FILE_PURPOSES),
    required: true,
  },
  ownerPersonId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Person',
    default: null,
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
});

fileSchema.plugin(auditPlugin);
fileSchema.index({ storageKey: 1 }, { unique: true });
fileSchema.index({ ownerPersonId: 1, purpose: 1 });

export const FileRecord = mongoose.models.File || mongoose.model('File', fileSchema);
