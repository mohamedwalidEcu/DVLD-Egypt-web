import express from 'express';
import { z } from 'zod';
import { ACCOUNT_TYPES, PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendSuccess } from '../../shared/utils/response.js';
import { getDashboardQueues, getDashboardStats } from './dashboard.service.js';

const statsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

const router = express.Router();

router.use(authenticate(ACCOUNT_TYPES.STAFF), authorize(PERMISSIONS.DASHBOARD_VIEW));

router.get(
  '/stats',
  validate({ query: statsQuerySchema }),
  async (req, res, next) => {
    try {
      const data = await getDashboardStats(req.query);
      return sendSuccess(res, data);
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/queues', async (req, res, next) => {
  try {
    const data = await getDashboardQueues(req.auth.permissions);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

export const dashboardRoutes = router;
