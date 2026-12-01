import express from 'express';
import { z } from 'zod';
import { ACCOUNT_TYPES, PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { uploadLimiter } from '../../shared/middleware/rateLimiter.js';
import { uploadNewsCoverMiddleware } from '../../shared/middleware/upload.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  createNewsArticle,
  getAdminNewsById,
  listAdminNews,
  publishNewsArticle,
  softDeleteNewsArticle,
  unpublishNewsArticle,
  updateNewsArticle,
  uploadNewsCoverImage,
} from './news.service.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const bilingualOptionalSchema = z.object({
  ar: z.string().trim().min(1).max(200),
  en: z.string().trim().max(200).optional(),
});

const coverImageSchema = z
  .object({
    fileId: objectIdSchema.nullable().optional(),
    alt: z
      .object({
        ar: z.string().trim().max(200).optional(),
        en: z.string().trim().max(200).optional(),
      })
      .optional(),
  })
  .nullable()
  .optional();

const createNewsSchema = z.object({
  title: bilingualOptionalSchema,
  summary: z.object({
    ar: z.string().trim().min(5).max(500),
    en: z.string().trim().max(500).optional(),
  }),
  content: z.object({
    ar: z.string().trim().min(5).max(30000),
    en: z.string().max(30000).optional(),
  }),
  coverImage: coverImageSchema,
  isPinned: z.boolean().default(false),
});

const updateNewsSchema = createNewsSchema.partial();

router.use(authenticate(ACCOUNT_TYPES.STAFF));

router.get(
  '/',
  authorize(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_PUBLISH),
  validate({
    query: paginationQuerySchema.extend({
      status: z.enum(['draft', 'published', 'unpublished']).optional(),
      q: z.string().trim().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, status, q } = req.query;
      const { items, total } = await listAdminNews({ page, limit, status, q });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/:id',
  authorize(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_PUBLISH),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const article = await getAdminNewsById(req.params.id);
      return sendSuccess(res, article);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/cover',
  authorize(PERMISSIONS.NEWS_MANAGE),
  uploadLimiter,
  uploadNewsCoverMiddleware,
  async (req, res, next) => {
    try {
      const uploaded = await uploadNewsCoverImage(req.verifiedFile, req.auth.userId);
      return sendSuccess(res, uploaded, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/',
  authorize(PERMISSIONS.NEWS_MANAGE),
  validate({ body: createNewsSchema }),
  async (req, res, next) => {
    try {
      const created = await createNewsArticle(
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  authorize(PERMISSIONS.NEWS_MANAGE),
  validate({ params: idParam, body: updateNewsSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateNewsArticle(
        req.params.id,
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/publish',
  authorize(PERMISSIONS.NEWS_PUBLISH),
  validate({
    params: idParam,
    body: z.object({ publishedAt: z.string().datetime({ offset: true }).optional() }).default({}),
  }),
  async (req, res, next) => {
    try {
      const updated = await publishNewsArticle(
        req.params.id,
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/unpublish',
  authorize(PERMISSIONS.NEWS_PUBLISH),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const updated = await unpublishNewsArticle(
        req.params.id,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id',
  authorize(PERMISSIONS.NEWS_MANAGE),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      await softDeleteNewsArticle(
        req.params.id,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  }
);

export const newsRoutes = router;
