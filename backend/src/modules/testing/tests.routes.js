import express from 'express';
import { z } from 'zod';
import {
  ACCOUNT_TYPES,
  APPOINTMENT_STATUS,
  PERMISSIONS,
  TEST_RESULTS,
  TEST_TYPE_CODES,
} from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  correctTestResult,
  listExaminerQueue,
  lookupTestForRetake,
  recordTestResult,
} from './tests.service.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const queueQuerySchema = paginationQuerySchema.extend({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  testTypeId: objectIdSchema.optional(),
  testTypeCode: z.enum(Object.values(TEST_TYPE_CODES)).optional(),
  status: z
    .enum([APPOINTMENT_STATUS.SCHEDULED, APPOINTMENT_STATUS.COMPLETED])
    .default(APPOINTMENT_STATUS.SCHEDULED),
});

const recordTestSchema = z.object({
  appointmentId: objectIdSchema,
  result: z.enum(Object.values(TEST_RESULTS)).optional(),
  score: z.number().int().min(0).max(100).nullable().optional(),
  notes: z.string().trim().max(500).default(''),
});

const correctTestSchema = z.object({
  result: z.enum(Object.values(TEST_RESULTS)).optional(),
  score: z.number().int().min(0).max(100).nullable().optional(),
  notes: z.string().trim().max(500).optional(),
  reason: z.string().trim().min(5).max(300),
});

router.use(authenticate(ACCOUNT_TYPES.STAFF));

router.get(
  '/queue',
  authorize(PERMISSIONS.TESTS_RECORD, PERMISSIONS.APPOINTMENTS_VIEW),
  validate({ query: queueQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, date, testTypeId, testTypeCode, status } = req.query;
      const { items, total } = await listExaminerQueue({
        date,
        testTypeId,
        testTypeCode,
        status,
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
  '/lookup',
  authorize(PERMISSIONS.APPOINTMENTS_MANAGE, PERMISSIONS.TESTS_RECORD, PERMISSIONS.APPLICATIONS_VIEW),
  validate({ query: z.object({ testNumber: z.coerce.number().int().positive() }) }),
  async (req, res, next) => {
    try {
      const result = await lookupTestForRetake({ testNumber: req.query.testNumber });
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/',
  authorize(PERMISSIONS.TESTS_RECORD),
  validate({ body: recordTestSchema }),
  async (req, res, next) => {
    try {
      const outcome = await recordTestResult(
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, outcome, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/correct',
  authorize(PERMISSIONS.TESTS_CORRECT),
  validate({ params: idParam, body: correctTestSchema }),
  async (req, res, next) => {
    try {
      const updated = await correctTestResult(
        req.params.id,
        req.body,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

export const testsRoutes = router;
