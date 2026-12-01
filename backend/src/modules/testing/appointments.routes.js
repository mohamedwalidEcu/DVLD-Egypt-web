import express from 'express';
import { z } from 'zod';
import {
  ACCOUNT_TYPES,
  APPOINTMENT_STATUS,
  PERMISSIONS,
  TEST_TYPE_CODES,
} from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { requireIdempotency } from '../../shared/middleware/idempotency.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import { TestType } from '../reference/testType.model.js';
import {
  bookAppointment,
  bookRetakeAndCreateApplication,
  cancelAppointment,
  listAppointments,
  markAppointmentNoShow,
  rescheduleAppointment,
} from './appointments.service.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const listQuerySchema = paginationQuerySchema.extend({
  status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
  testTypeCode: z.enum(Object.values(TEST_TYPE_CODES)).optional(),
  applicationId: objectIdSchema.optional(),
});

const staffBookSchema = z
  .object({
    applicationId: objectIdSchema,
    testTypeId: objectIdSchema,
    slotId: objectIdSchema.optional(),
    appointmentDate: z.string().datetime({ offset: true }).optional(),
    collectCashNow: z.boolean().default(true),
  })
  .refine((data) => Boolean(data.slotId || data.appointmentDate), {
    message: 'Either slotId or appointmentDate is required',
  });

const staffRetakeSchema = z
  .object({
    failedTestId: objectIdSchema.optional(),
    previousTestNumber: z.coerce.number().int().positive().optional(),
    slotId: objectIdSchema.optional(),
    appointmentDate: z.string().datetime({ offset: true }).optional(),
    collectCashNow: z.boolean().default(true),
  })
  .refine((data) => Boolean(data.failedTestId || data.previousTestNumber), {
    message: 'Either failedTestId or previousTestNumber is required',
  })
  .refine((data) => Boolean(data.slotId || data.appointmentDate), {
    message: 'Either slotId or appointmentDate is required',
  });

const rescheduleSchema = z
  .object({
    slotId: objectIdSchema.optional(),
    appointmentDate: z.string().datetime({ offset: true }).optional(),
    collectCashNow: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.slotId || data.appointmentDate), {
    message: 'Either slotId or appointmentDate is required',
  });

router.use(authenticate(ACCOUNT_TYPES.STAFF));

router.get(
  '/',
  authorize(PERMISSIONS.APPOINTMENTS_VIEW),
  validate({ query: listQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, status, testTypeCode, applicationId } = req.query;
      const filter = {};
      if (status) filter.status = status;
      if (applicationId) filter.applicationId = applicationId;
      if (testTypeCode) {
        const tt = await TestType.findOne({ code: testTypeCode }).lean();
        if (!tt) return sendPaginated(res, [], { page, limit, total: 0 });
        filter.testTypeId = tt._id;
      }

      const { items, total } = await listAppointments({
        filter,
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
  '/',
  authorize(PERMISSIONS.APPOINTMENTS_MANAGE),
  requireIdempotency({ required: false }),
  validate({ body: staffBookSchema }),
  async (req, res, next) => {
    try {
      const result = await bookAppointment(
        {
          ...req.body,
          idempotencyKey: req.headers['idempotency-key'],
        },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.STAFF,
          permissionsSet: req.auth.permissions,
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
  '/retake',
  authorize(PERMISSIONS.APPOINTMENTS_MANAGE),
  requireIdempotency({ required: false }),
  validate({ body: staffRetakeSchema }),
  async (req, res, next) => {
    try {
      const result = await bookRetakeAndCreateApplication(
        {
          ...req.body,
          idempotencyKey: req.headers['idempotency-key'],
        },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.STAFF,
          permissionsSet: req.auth.permissions,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/reschedule',
  authorize(PERMISSIONS.APPOINTMENTS_MANAGE),
  validate({ params: idParam, body: rescheduleSchema }),
  async (req, res, next) => {
    try {
      const updated = await rescheduleAppointment(
        req.params.id,
        req.body,
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.STAFF,
          permissionsSet: req.auth.permissions,
        },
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
  authorize(PERMISSIONS.APPOINTMENTS_MANAGE),
  validate({
    params: idParam,
    body: z.object({ reason: z.string().trim().max(300).optional() }).default({}),
  }),
  async (req, res, next) => {
    try {
      const updated = await cancelAppointment(
        req.params.id,
        { reason: req.body.reason },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.STAFF,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/no-show',
  authorize(PERMISSIONS.APPOINTMENTS_MANAGE),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const updated = await markAppointmentNoShow(
        req.params.id,
        { staffUserId: req.auth.userId, staffPersonId: req.auth.personId },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

export const appointmentsRoutes = router;
