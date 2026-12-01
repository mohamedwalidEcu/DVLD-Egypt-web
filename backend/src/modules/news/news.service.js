import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ACCOUNT_TYPES, FILE_PURPOSES } from '../../config/constants.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { sanitizeRichHtml } from '../../shared/utils/htmlSanitizer.js';
import { recordActivity } from '../audit/audit.service.js';
import { storeUploadedFile } from '../files/files.service.js';
import { NewsArticle } from './news.model.js';

export function formatNewsResponse(doc) {
  if (!doc) return null;
  const coverId = doc.coverImage?.fileId ? String(doc.coverImage.fileId) : null;
  return {
    id: String(doc._id),
    slug: doc.slug,
    title: {
      ar: doc.title?.ar || '',
      en: doc.title?.en || '',
    },
    summary: {
      ar: doc.summary?.ar || '',
      en: doc.summary?.en || '',
    },
    content: {
      ar: doc.content?.ar || '',
      en: doc.content?.en || '',
    },
    coverImage: coverId
      ? {
          fileId: coverId,
          url: `/api/v1/public/files/${coverId}`,
          alt: doc.coverImage?.alt || { ar: '', en: '' },
        }
      : null,
    status: doc.status,
    publishedAt: doc.publishedAt || null,
    isPinned: Boolean(doc.isPinned),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function createUniqueSlug(titleEn, titleAr) {
  const source = (titleEn && titleEn.trim()) || titleAr || 'news';
  const ascii = source
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);

  const base = ascii || `news-${crypto.randomBytes(3).toString('hex')}`;
  let candidate = base;
  let counter = 0;

  while (await NewsArticle.exists({ slug: candidate })) {
    counter += 1;
    candidate = `${base}-${counter}-${crypto.randomBytes(2).toString('hex')}`;
  }
  return candidate;
}

export async function uploadNewsCoverImage(verifiedFile, actorUserId) {
  const stored = await storeUploadedFile(verifiedFile, {
    purpose: FILE_PURPOSES.NEWS_COVER,
    visibility: 'public',
    ownerPersonId: null,
    uploadedBy: actorUserId,
  });

  return {
    fileId: String(stored._id),
    url: `/api/v1/public/files/${stored._id}`,
    originalName: stored.originalName,
    mimeType: stored.mimeType,
  };
}

export async function createNewsArticle(input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const slug = await createUniqueSlug(input.title?.en, input.title?.ar);
    const sanitizedContentAr = sanitizeRichHtml(input.content.ar);
    const sanitizedContentEn = input.content.en ? sanitizeRichHtml(input.content.en) : '';

    if (!sanitizedContentAr) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'Arabic article content is required after sanitization'
      );
    }

    const [created] = await NewsArticle.create(
      [
        {
          slug,
          title: {
            ar: input.title.ar.trim(),
            en: input.title.en?.trim() || '',
          },
          summary: {
            ar: input.summary.ar.trim(),
            en: input.summary.en?.trim() || '',
          },
          content: {
            ar: sanitizedContentAr,
            en: sanitizedContentEn,
          },
          coverImage: input.coverImage?.fileId
            ? {
                fileId: input.coverImage.fileId,
                alt: {
                  ar: input.coverImage.alt?.ar?.trim() || '',
                  en: input.coverImage.alt?.en?.trim() || '',
                },
              }
            : { fileId: null, alt: { ar: '', en: '' } },
          status: 'draft',
          isPinned: Boolean(input.isPinned),
          isDeleted: false,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        },
      ],
      { session }
    );

    await recordActivity(
      {
        actorUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'news.created',
        entityType: 'NewsArticle',
        entityId: created._id,
        summary: {
          ar: `إنشاء مسودة خبر: ${created.title.ar}`,
          en: `Created news draft: ${created.title.en || created.title.ar}`,
        },
        meta: auditMeta,
      },
      session
    );

    return formatNewsResponse(created);
  });
}

export async function updateNewsArticle(id, input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const article = await NewsArticle.findOne({ _id: id, isDeleted: false }).session(session);
    if (!article) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'News article not found');
    }

    if (input.title?.ar !== undefined) article.title.ar = input.title.ar.trim();
    if (input.title?.en !== undefined) article.title.en = input.title.en.trim();
    if (input.summary?.ar !== undefined) article.summary.ar = input.summary.ar.trim();
    if (input.summary?.en !== undefined) article.summary.en = input.summary.en.trim();
    if (input.content?.ar !== undefined) {
      const cleaned = sanitizeRichHtml(input.content.ar);
      if (!cleaned) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Arabic content cannot be empty');
      }
      article.content.ar = cleaned;
    }
    if (input.content?.en !== undefined) {
      article.content.en = input.content.en ? sanitizeRichHtml(input.content.en) : '';
    }
    if (input.coverImage !== undefined) {
      article.coverImage = input.coverImage?.fileId
        ? {
            fileId: input.coverImage.fileId,
            alt: {
              ar: input.coverImage.alt?.ar?.trim() || '',
              en: input.coverImage.alt?.en?.trim() || '',
            },
          }
        : { fileId: null, alt: { ar: '', en: '' } };
    }
    if (input.isPinned !== undefined) {
      article.isPinned = Boolean(input.isPinned);
    }

    article.updatedBy = actorUserId;
    await article.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'news.updated',
        entityType: 'NewsArticle',
        entityId: article._id,
        summary: {
          ar: `تحديث خبر: ${article.title.ar}`,
          en: `Updated news article: ${article.title.en || article.title.ar}`,
        },
        meta: auditMeta,
      },
      session
    );

    return formatNewsResponse(article);
  });
}

export async function publishNewsArticle(id, { publishedAt = null }, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const article = await NewsArticle.findOne({ _id: id, isDeleted: false }).session(session);
    if (!article) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'News article not found');
    }

    article.status = 'published';
    article.publishedAt = publishedAt ? new Date(publishedAt) : article.publishedAt || new Date();
    article.updatedBy = actorUserId;
    await article.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'news.published',
        entityType: 'NewsArticle',
        entityId: article._id,
        summary: {
          ar: `نشر خبر: ${article.title.ar}`,
          en: `Published news article: ${article.title.en || article.title.ar}`,
        },
        meta: auditMeta,
      },
      session
    );

    return formatNewsResponse(article);
  });
}

export async function unpublishNewsArticle(id, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const article = await NewsArticle.findOne({ _id: id, isDeleted: false }).session(session);
    if (!article) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'News article not found');
    }

    article.status = 'unpublished';
    article.updatedBy = actorUserId;
    await article.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'news.unpublished',
        entityType: 'NewsArticle',
        entityId: article._id,
        summary: {
          ar: `إلغاء نشر خبر: ${article.title.ar}`,
          en: `Unpublished news article: ${article.title.en || article.title.ar}`,
        },
        meta: auditMeta,
      },
      session
    );

    return formatNewsResponse(article);
  });
}

export async function softDeleteNewsArticle(id, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const article = await NewsArticle.findOne({ _id: id, isDeleted: false }).session(session);
    if (!article) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'News article not found');
    }

    article.isDeleted = true;
    article.status = 'unpublished';
    article.updatedBy = actorUserId;
    await article.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'news.deleted',
        entityType: 'NewsArticle',
        entityId: article._id,
        summary: {
          ar: `حذف خبر: ${article.title.ar}`,
          en: `Soft-deleted news article: ${article.title.en || article.title.ar}`,
        },
        meta: auditMeta,
      },
      session
    );
  });
}

export async function listAdminNews({ status = '', q = '', page = 1, limit = 20 }) {
  const filter = { isDeleted: false };
  if (status) filter.status = status;
  if (q.trim()) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ 'title.ar': regex }, { 'title.en': regex }, { slug: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    NewsArticle.find(filter)
      .sort({ isPinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    NewsArticle.countDocuments(filter),
  ]);

  return {
    items: items.map(formatNewsResponse),
    total,
  };
}

export async function getAdminNewsById(id) {
  const article = await NewsArticle.findOne({ _id: id, isDeleted: false }).lean();
  if (!article) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'News article not found');
  }
  return formatNewsResponse(article);
}

export async function listPublicNews({ page = 1, limit = 10 }) {
  const filter = {
    status: 'published',
    publishedAt: { $lte: new Date() },
    isDeleted: false,
  };
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    NewsArticle.find(filter)
      .sort({ isPinned: -1, publishedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    NewsArticle.countDocuments(filter),
  ]);

  return {
    items: items.map(formatNewsResponse),
    total,
  };
}

export async function getPublicNewsArticle(slugOrId) {
  const baseFilter = {
    status: 'published',
    publishedAt: { $lte: new Date() },
    isDeleted: false,
  };

  const query = mongoose.isValidObjectId(slugOrId)
    ? { ...baseFilter, $or: [{ _id: slugOrId }, { slug: slugOrId.toLowerCase() }] }
    : { ...baseFilter, slug: slugOrId.toLowerCase() };

  const article = await NewsArticle.findOne(query).lean();
  if (!article) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'News article not found');
  }

  return formatNewsResponse(article);
}
