import mongoose from 'mongoose';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const newsSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 140,
    },
    title: {
      ar: { type: String, required: true, trim: true, maxlength: 200 },
      en: { type: String, trim: true, maxlength: 200, default: '' },
    },
    summary: {
      ar: { type: String, required: true, trim: true, maxlength: 500 },
      en: { type: String, trim: true, maxlength: 500, default: '' },
    },
    content: {
      ar: { type: String, required: true, maxlength: 30000 },
      en: { type: String, maxlength: 30000, default: '' },
    },
    coverImage: {
      fileId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'File',
        default: null,
      },
      alt: {
        ar: { type: String, trim: true, maxlength: 200, default: '' },
        en: { type: String, trim: true, maxlength: 200, default: '' },
      },
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'unpublished'],
      default: 'draft',
      required: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { optimisticConcurrency: true }
);

newsSchema.plugin(auditPlugin);

newsSchema.index({ slug: 1 }, { unique: true });
newsSchema.index({ status: 1, publishedAt: -1 });
newsSchema.index({ isDeleted: 1, isPinned: -1, publishedAt: -1 });

export const NewsArticle =
  mongoose.models.NewsArticle || mongoose.model('NewsArticle', newsSchema);
