import express from 'express';
import { z } from 'zod';
import { DOCUMENT_TYPES, PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { uploadLimiter } from '../../shared/middleware/rateLimiter.js';
import { uploadDocumentMiddleware } from '../../shared/middleware/upload.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  listPersonDocuments,
  reviewDocument,
  uploadPersonDocument,
} from './documents.service.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

router.use(authenticate('staff'));

router.get(
  '/',
  authorize(PERMISSIONS.APPLICATIONS_VIEW, PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.DOCUMENTS_REVIEW),
  validate({
    query: z.object({
      personId: objectIdSchema,
      applicationId: objectIdSchema.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const docs = await listPersonDocuments(req.query.personId, {
        applicationId: req.query.applicationId,
      });
      return sendSuccess(res, docs);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/',
  authorize(PERMISSIONS.PEOPLE_UPDATE, PERMISSIONS.APPLICATIONS_CREATE),
  uploadLimiter,
  uploadDocumentMiddleware,
  validate({
    body: z.object({
      personId: objectIdSchema,
      applicationId: objectIdSchema.optional(),
      type: z.enum(Object.values(DOCUMENT_TYPES)),
    }),
  }),
  async (req, res, next) => {
    try {
      const created = await uploadPersonDocument(
        {
          personId: req.body.personId,
          applicationId: req.body.applicationId || null,
          type: req.body.type,
          verifiedFile: req.verifiedFile,
          actorUserId: req.auth.userId,
          actorAccountType: 'staff',
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/accept',
  authorize(PERMISSIONS.DOCUMENTS_REVIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const updated = await reviewDocument(
        req.params.id,
        { decision: 'accept' },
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
  '/:id/reject',
  authorize(PERMISSIONS.DOCUMENTS_REVIEW),
  validate({
    params: idParam,
    body: z.object({ reason: z.string().trim().min(3).max(300) }),
  }),
  async (req, res, next) => {
    try {
      const updated = await reviewDocument(
        req.params.id,
        { decision: 'reject', reason: req.body.reason },
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

export const documentsRoutes = router;
