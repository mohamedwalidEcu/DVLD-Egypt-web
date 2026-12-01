import express from 'express';
import { PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  archiveUser,
  createStaffUser,
  getUserById,
  listUsers,
  resetStaffUserPassword,
  setUserActiveStatus,
  updateStaffUser,
} from './user.service.js';
import {
  createStaffUserSchema,
  listUsersQuerySchema,
  resetUserPasswordSchema,
  updateStaffUserSchema,
  userIdParamSchema,
} from './user.validators.js';

const router = express.Router();

router.use(authenticate('staff'));

router.get(
  '/',
  authorize(PERMISSIONS.USERS_VIEW),
  validate({ query: listUsersQuerySchema }),
  async (req, res, next) => {
    try {
      const { items, total } = await listUsers(req.query, req.auth.permissions);
      return sendPaginated(res, items, {
        page: req.query.page,
        limit: req.query.limit,
        total,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/:id',
  authorize(PERMISSIONS.USERS_VIEW),
  validate({ params: userIdParamSchema }),
  async (req, res, next) => {
    try {
      const user = await getUserById(req.params.id, req.auth.permissions);
      return sendSuccess(res, user);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/',
  authorize(PERMISSIONS.USERS_MANAGE),
  validate({ body: createStaffUserSchema }),
  async (req, res, next) => {
    try {
      const created = await createStaffUser(
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  authorize(PERMISSIONS.USERS_MANAGE),
  validate({ params: userIdParamSchema, body: updateStaffUserSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateStaffUser(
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

router.post(
  '/:id/activate',
  authorize(PERMISSIONS.USERS_MANAGE),
  validate({ params: userIdParamSchema }),
  async (req, res, next) => {
    try {
      const result = await setUserActiveStatus(
        req.params.id,
        true,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/deactivate',
  authorize(PERMISSIONS.USERS_MANAGE),
  validate({ params: userIdParamSchema }),
  async (req, res, next) => {
    try {
      const result = await setUserActiveStatus(
        req.params.id,
        false,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/reset-password',
  authorize(PERMISSIONS.USERS_MANAGE),
  validate({ params: userIdParamSchema, body: resetUserPasswordSchema }),
  async (req, res, next) => {
    try {
      const result = await resetStaffUserPassword(
        req.params.id,
        req.body.temporaryPassword,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id',
  authorize(PERMISSIONS.USERS_MANAGE),
  validate({ params: userIdParamSchema }),
  async (req, res, next) => {
    try {
      await archiveUser(req.params.id, req.auth.userId, extractRequestAuditMeta(req));
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  }
);

export const userRoutes = router;
