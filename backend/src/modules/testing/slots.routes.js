import express from 'express';
import { z } from 'zod';
import { ACCOUNT_TYPES, PERMISSIONS, TEST_TYPE_CODES } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import { createSlots, deleteSlot, listStaffSlots, updateSlot } from './slots.service.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const listSlotsQuerySchema = paginationQuerySchema.extend({
  testTypeId: objectIdSchema.optional(),
  testTypeCode: z.enum(Object.values(TEST_TYPE_CODES)).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  activeOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

const createSlotsSchema = z.object({
  testTypeId: objectIdSchema,
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  location: z.string().trim().min(2).max(120).default('Cairo Central Traffic Unit'),
  capacity: z.number().int().min(1).max(500),
  allowCitizenBooking: z.boolean().optional(),
  repeatCount: z.number().int().min(1).max(30).default(1),
  repeatIntervalDays: z.number().int().min(1).max(7).default(1),
});

const updateSlotSchema = z.object({
  capacity: z.number().int().min(1).max(500).optional(),
  isActive: z.boolean().optional(),
  allowCitizenBooking: z.boolean().optional(),
  location: z.string().trim().min(2).max(120).optional(),
});

router.use(authenticate(ACCOUNT_TYPES.STAFF));

router.get(
  '/',
  authorize(PERMISSIONS.SLOTS_MANAGE, PERMISSIONS.APPOINTMENTS_VIEW, PERMISSIONS.APPOINTMENTS_MANAGE),
  validate({ query: listSlotsQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, testTypeId, testTypeCode, from, to, activeOnly } = req.query;
      const { items, total } = await listStaffSlots({
        testTypeId,
        testTypeCode,
        from,
        to,
        activeOnly,
        page,
        limit,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/',
  authorize(PERMISSIONS.SLOTS_MANAGE),
  validate({ body: createSlotsSchema }),
  async (req, res, next) => {
    try {
      const created = await createSlots(req.body, req.auth.userId, extractRequestAuditMeta(req));
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  authorize(PERMISSIONS.SLOTS_MANAGE),
  validate({ params: idParam, body: updateSlotSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateSlot(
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

router.delete(
  '/:id',
  authorize(PERMISSIONS.SLOTS_MANAGE),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const deleted = await deleteSlot(
        req.params.id,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, deleted);
    } catch (err) {
      return next(err);
    }
  }
);

export const slotsRoutes = router;
