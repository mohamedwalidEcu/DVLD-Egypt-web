import express from 'express';
import { z } from 'zod';
import {
  APPLICATION_CHANNELS,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  PERMISSIONS,
} from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { requireIdempotency } from '../../shared/middleware/idempotency.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import { Person } from '../people/person.model.js';
import {
  cancelApplication,
  getApplicationDetails,
  listApplications,
  reviewApplication,
  submitApplication,
} from './applications.service.js';
import { checkApplicationEligibility } from './eligibilityEngine.js';
import { evaluateIssuanceChecklist } from '../licensing/licenses.service.js';
import { Application } from './application.model.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const listAppsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(Object.values(APPLICATION_STATUS)).optional(),
  type: z.enum(Object.values(APPLICATION_TYPE_CODES)).optional(),
  channel: z.enum(Object.values(APPLICATION_CHANNELS)).optional(),
  applicationNumber: z.string().trim().optional(),
  nationalId: z.string().trim().optional(),
});

const counterIntakeSchema = z.object({
  applicantPersonId: objectIdSchema,
  type: z.enum(Object.values(APPLICATION_TYPE_CODES)),
  licenseClassId: objectIdSchema.optional(),
  sourceLicenseId: objectIdSchema.optional(),
  detentionId: objectIdSchema.optional(),
  documentIds: z.array(objectIdSchema).default([]),
  collectCashNow: z.boolean().default(true),
  notes: z.string().trim().max(500).default(''),
});

router.use(authenticate('staff'));

router.get(
  '/',
  authorize(PERMISSIONS.APPLICATIONS_VIEW),
  validate({ query: listAppsQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, ...filters } = req.query;
      const { items, total } = await listApplications({
        query: filters,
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
  '/:id',
  authorize(PERMISSIONS.APPLICATIONS_VIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const details = await getApplicationDetails(req.params.id, {
        permissionsSet: req.auth.permissions,
      });
      return sendSuccess(res, details);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/:id/issuance-check',
  authorize(PERMISSIONS.APPLICATIONS_VIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const result = await evaluateIssuanceChecklist(req.params.id);
      return sendSuccess(res, {
        ready: result.ready,
        failedChecks: result.failedChecks,
        checks: result.checks,
        classFeePiasters: result.classFeePiasters,
        paidClassFeePiasters: result.paidClassFeePiasters,
        suggestedNotes: result.suggestedNotes,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/:id/eligibility',
  authorize(PERMISSIONS.APPLICATIONS_VIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const app = await Application.findById(req.params.id).lean();
      if (!app) {
        return next(new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found'));
      }
      const person = await Person.findById(app.applicantPersonId).lean();
      const result = await checkApplicationEligibility({
        person,
        type: app.type,
        licenseClassId: app.licenseClassId,
        sourceLicenseId: app.sourceLicenseId,
        detentionId: app.detentionId,
        channel: app.channel,
      });
      return sendSuccess(res, {
        eligible: result.eligible,
        reasons: result.reasons,
        estimatedFees: result.estimatedFees,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/',
  authorize(PERMISSIONS.APPLICATIONS_CREATE),
  requireIdempotency({ required: false }),
  validate({ body: counterIntakeSchema }),
  async (req, res, next) => {
    try {
      if (req.body.collectCashNow && !req.auth.permissions.has(PERMISSIONS.PAYMENTS_COLLECT_CASH)) {
        return next(
          new AppError(
            403,
            ERROR_CODES.FORBIDDEN,
            'payments.collect_cash permission is required to collect cash immediately'
          )
        );
      }

      const result = await submitApplication(
        {
          ...req.body,
          channel: APPLICATION_CHANNELS.COUNTER,
          actorUserId: req.auth.userId,
          actorAccountType: 'staff',
          idempotencyKey: req.headers['idempotency-key'],
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/approve',
  authorize(PERMISSIONS.APPLICATIONS_REVIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const updated = await reviewApplication(
        req.params.id,
        { decision: 'approve' },
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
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
  authorize(PERMISSIONS.APPLICATIONS_REVIEW),
  validate({
    params: idParam,
    body: z.object({ reason: z.string().trim().min(5).max(500) }),
  }),
  async (req, res, next) => {
    try {
      const updated = await reviewApplication(
        req.params.id,
        { decision: 'reject', reason: req.body.reason },
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/cancel',
  authorize(PERMISSIONS.APPLICATIONS_CANCEL),
  validate({
    params: idParam,
    body: z.object({ reason: z.string().trim().max(500).optional() }),
  }),
  async (req, res, next) => {
    try {
      const updated = await cancelApplication(
        req.params.id,
        { reason: req.body.reason },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: 'staff',
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

export const applicationsRoutes = router;
