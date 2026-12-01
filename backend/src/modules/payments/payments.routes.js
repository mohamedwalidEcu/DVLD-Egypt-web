import express from 'express';
import { z } from 'zod';
import {
  PAYMENT_METHODS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUS,
  PERMISSIONS,
} from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { requireIdempotency } from '../../shared/middleware/idempotency.js';
import { validate } from '../../shared/middleware/validate.js';
import { toAsciiDigits } from '../../shared/utils/arabicNormalize.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  collectCashPayment,
  getPaymentDetails,
  listPayments,
  refundPayment,
} from './payments.service.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const listPaymentsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(Object.values(PAYMENT_STATUS)).optional(),
  method: z.enum(Object.values(PAYMENT_METHODS)).optional(),
  paymentNumber: z.string().trim().optional(),
  applicationId: objectIdSchema.optional(),
});

const collectCashSchema = z.object({
  applicationId: objectIdSchema,
  appointmentId: objectIdSchema.optional(),
  purpose: z.enum(Object.values(PAYMENT_PURPOSES)).default(PAYMENT_PURPOSES.APPLICATION_FEE),
});

const refundSchema = z.object({
  reason: z.string().trim().min(5).max(300),
});

router.use(authenticate('staff'));

router.get(
  '/',
  authorize(PERMISSIONS.PAYMENTS_VIEW),
  validate({ query: listPaymentsQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, status, method, paymentNumber, applicationId } = req.query;
      const filter = {};
      if (status) filter.status = status;
      if (method) filter.method = method;
      if (applicationId) filter.applicationId = applicationId;
      if (paymentNumber) {
        const num = Number(toAsciiDigits(paymentNumber).replace(/\D/g, ''));
        if (num > 0) filter.paymentNumber = num;
      }

      const { items, total } = await listPayments({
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

router.get(
  '/:id',
  authorize(PERMISSIONS.PAYMENTS_VIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const payment = await getPaymentDetails(req.params.id, {
        permissionsSet: req.auth.permissions,
      });
      return sendSuccess(res, payment);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/cash',
  authorize(PERMISSIONS.PAYMENTS_COLLECT_CASH),
  requireIdempotency({ required: false }),
  validate({ body: collectCashSchema }),
  async (req, res, next) => {
    try {
      const payment = await collectCashPayment(
        {
          applicationId: req.body.applicationId,
          appointmentId: req.body.appointmentId,
          purpose: req.body.purpose,
          staffUserId: req.auth.userId,
          staffPersonId: req.auth.personId,
          idempotencyKey: req.headers['idempotency-key'],
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, payment, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/refund',
  authorize(PERMISSIONS.PAYMENTS_REFUND),
  validate({ params: idParam, body: refundSchema }),
  async (req, res, next) => {
    try {
      const refunded = await refundPayment(
        req.params.id,
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, refunded);
    } catch (err) {
      return next(err);
    }
  }
);

export const paymentsRoutes = router;
