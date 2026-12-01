import { z } from 'zod';
import { PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { ActivityLog } from './activityLog.model.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import express from 'express';

const listAuditQuerySchema = paginationQuerySchema.extend({
  action: z.string().trim().optional(),
  entityType: z.string().trim().optional(),
  entityId: objectIdSchema.optional(),
  actorUserId: objectIdSchema.optional(),
  requestId: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
});

const router = express.Router();

router.use(authenticate('staff'), authorize(PERMISSIONS.AUDIT_VIEW));

router.get('/', validate({ query: listAuditQuerySchema }), async (req, res, next) => {
  try {
    const { page, limit, action, entityType, entityId, actorUserId, requestId, from, to } =
      req.query;
    const filter = {};
    if (action) filter.action = action;
    if (entityType) filter.entityType = entityType;
    if (entityId) filter.entityId = entityId;
    if (actorUserId) filter.actorUserId = actorUserId;
    if (requestId) filter.requestId = requestId;
    if (from || to) {
      filter.at = {};
      if (from) filter.at.$gte = new Date(from);
      if (to) {
        const toDate = new Date(to);
        if (to.length === 10) {
          toDate.setUTCHours(23, 59, 59, 999);
        }
        filter.at.$lte = toDate;
      }
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      ActivityLog.find(filter)
        .sort({ at: -1 })
        .skip(skip)
        .limit(limit)
        .populate({ path: 'actorUserId', select: 'username email accountType' })
        .lean(),
      ActivityLog.countDocuments(filter),
    ]);

    return sendPaginated(res, items, { page, limit, total });
  } catch (err) {
    return next(err);
  }
});

router.get(
  '/:id',
  validate({ params: z.object({ id: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const log = await ActivityLog.findById(req.params.id)
        .populate({ path: 'actorUserId', select: 'username email accountType' })
        .lean();
      if (!log) {
        return next(new AppError(404, ERROR_CODES.NOT_FOUND, 'Activity log entry not found'));
      }
      return sendSuccess(res, log);
    } catch (err) {
      return next(err);
    }
  }
);

export const auditRoutes = router;
