import express from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  listApplicationTypes,
  listLicenseClasses,
  listSettings,
  listTestTypes,
  updateApplicationType,
  updateLicenseClass,
  updateSetting,
  updateTestType,
} from './reference.service.js';

const router = express.Router();

const idParam = z.object({ id: objectIdSchema });

const updateLicenseClassSchema = z.object({
  minimumAge: z.number().int().min(16).max(80).optional(),
  validityYears: z.number().int().min(1).max(20).optional(),
  feePiasters: z.number().int().min(0).optional(),
});

const updateTestTypeSchema = z.object({
  feePiasters: z.number().int().min(0).optional(),
  passingScore: z.number().int().min(0).max(100).nullable().optional(),
});

const updateApplicationTypeSchema = z.object({
  feePiasters: z.number().int().min(0).optional(),
  isOnlineEnabled: z.boolean().optional(),
});

router.use(authenticate('staff'));

// License Classes
router.get('/license-classes', authorize(), async (_req, res, next) => {
  try {
    return sendSuccess(res, await listLicenseClasses());
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/license-classes/:id',
  authorize(PERMISSIONS.LICENSE_CLASSES_UPDATE),
  validate({ params: idParam, body: updateLicenseClassSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateLicenseClass(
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

// Test Types
router.get('/test-types', authorize(), async (_req, res, next) => {
  try {
    return sendSuccess(res, await listTestTypes());
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/test-types/:id',
  authorize(PERMISSIONS.TEST_TYPES_UPDATE),
  validate({ params: idParam, body: updateTestTypeSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateTestType(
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

// Application Types
router.get('/application-types', authorize(), async (_req, res, next) => {
  try {
    return sendSuccess(res, await listApplicationTypes());
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/application-types/:id',
  authorize(PERMISSIONS.APPLICATION_TYPES_UPDATE),
  validate({ params: idParam, body: updateApplicationTypeSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateApplicationType(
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

// Settings
router.get('/settings', authorize(PERMISSIONS.SETTINGS_MANAGE), async (_req, res, next) => {
  try {
    return sendSuccess(res, await listSettings());
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/settings/:key',
  authorize(PERMISSIONS.SETTINGS_MANAGE),
  validate({
    params: z.object({ key: z.string().trim().min(1) }),
    body: z.object({ value: z.any() }),
  }),
  async (req, res, next) => {
    try {
      const updated = await updateSetting(
        req.params.key,
        req.body.value,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

export const referenceRoutes = router;
