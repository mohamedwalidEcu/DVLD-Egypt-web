import express from 'express';
import { z } from 'zod';
import { ACCOUNT_TYPES, PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  getLicenseDetails,
  issueLocalLicense,
  issueRenewedOrReplacedLicense,
  listDrivers,
  listLicenses,
} from './licenses.service.js';
import {
  detainLicense,
  listDetentions,
  releaseDetainedLicense,
} from './detentions.service.js';
import {
  issueInternationalLicense,
  listInternationalLicenses,
} from './internationalLicenses.service.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const listLicensesQuerySchema = paginationQuerySchema.extend({
  nationalId: z.string().trim().optional(),
  licenseNumber: z.string().trim().optional(),
  driverId: objectIdSchema.optional(),
  personId: objectIdSchema.optional(),
});

const listDriversQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().optional(),
});

const issueLicenseSchema = z.object({
  applicationId: objectIdSchema,
  notes: z.string().trim().max(500).optional(),
});

const renewOrReplaceSchema = z.object({
  applicationId: objectIdSchema,
  oldLicenseSurrendered: z.boolean().default(false),
  notes: z.string().trim().max(500).optional(),
});

const detainLicenseSchema = z
  .object({
    licenseId: objectIdSchema.optional(),
    licenseNumber: z.coerce.number().int().positive().optional(),
    fineFeesPiasters: z.number().int().min(100),
    reason: z.string().trim().min(5).max(500),
    reasonCode: z
      .enum(['traffic_violation', 'court_order', 'medical_hold', 'administrative', 'other'])
      .default('traffic_violation'),
    detainDate: z.string().datetime({ offset: true }).optional(),
  })
  .refine((d) => Boolean(d.licenseId || d.licenseNumber), {
    message: 'Either licenseId or licenseNumber is required',
  });

const releaseDetentionSchema = z.object({
  applicationId: objectIdSchema,
});

router.use(authenticate(ACCOUNT_TYPES.STAFF));

router.get(
  '/licenses',
  authorize(PERMISSIONS.LICENSES_VIEW),
  validate({ query: listLicensesQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, ...query } = req.query;
      const { items, total } = await listLicenses({
        query,
        page,
        limit,
        permissionsSet: req.auth.permissions,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/licenses/:id',
  authorize(PERMISSIONS.LICENSES_VIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const item = await getLicenseDetails(req.params.id, {
        permissionsSet: req.auth.permissions,
      });
      return sendSuccess(res, item);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/licenses/issue',
  authorize(PERMISSIONS.LICENSES_ISSUE),
  validate({ body: issueLicenseSchema }),
  async (req, res, next) => {
    try {
      const issued = await issueLocalLicense(
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, issued, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/licenses/renew',
  authorize(PERMISSIONS.LICENSES_RENEW),
  validate({ body: renewOrReplaceSchema }),
  async (req, res, next) => {
    try {
      const renewed = await issueRenewedOrReplacedLicense(
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, renewed, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/licenses/replace',
  authorize(PERMISSIONS.LICENSES_REPLACE),
  validate({ body: renewOrReplaceSchema }),
  async (req, res, next) => {
    try {
      const replaced = await issueRenewedOrReplacedLicense(
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, replaced, 201);
    } catch (err) {
      return next(err);
    }
  }
);

// Detentions (T8 / T9)
router.get(
  '/detentions',
  authorize(PERMISSIONS.DETENTIONS_VIEW),
  validate({
    query: paginationQuerySchema.extend({
      isReleased: z.enum(['true', 'false']).optional(),
      licenseNumber: z.string().trim().optional(),
      detentionNumber: z.string().trim().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, ...query } = req.query;
      const { items, total } = await listDetentions({
        query,
        page,
        limit,
        permissionsSet: req.auth.permissions,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/detentions',
  authorize(PERMISSIONS.DETENTIONS_CREATE),
  validate({ body: detainLicenseSchema }),
  async (req, res, next) => {
    try {
      const created = await detainLicense(
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/detentions/release',
  authorize(PERMISSIONS.DETENTIONS_RELEASE),
  validate({ body: releaseDetentionSchema }),
  async (req, res, next) => {
    try {
      const released = await releaseDetainedLicense(
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, released);
    } catch (err) {
      return next(err);
    }
  }
);

// International Driving Licenses (T10)
router.get(
  '/international-licenses',
  authorize(PERMISSIONS.INTERNATIONAL_LICENSES_VIEW),
  validate({
    query: paginationQuerySchema.extend({
      internationalLicenseNumber: z.string().trim().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, ...query } = req.query;
      const { items, total } = await listInternationalLicenses({
        query,
        page,
        limit,
        permissionsSet: req.auth.permissions,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/international-licenses/issue',
  authorize(PERMISSIONS.INTERNATIONAL_LICENSES_ISSUE),
  validate({ body: issueLicenseSchema }),
  async (req, res, next) => {
    try {
      const issued = await issueInternationalLicense(
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, issued, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/drivers',
  authorize(PERMISSIONS.DRIVERS_VIEW),
  validate({ query: listDriversQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, q } = req.query;
      const { items, total } = await listDrivers({
        q,
        page,
        limit,
        permissionsSet: req.auth.permissions,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

export const licensingRoutes = router;
