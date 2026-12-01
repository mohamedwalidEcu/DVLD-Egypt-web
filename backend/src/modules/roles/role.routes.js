import express from 'express';
import { PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendSuccess } from '../../shared/utils/response.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  createRole,
  deleteRole,
  getPermissionCatalog,
  getRoleById,
  listRoles,
  updateRole,
} from './role.service.js';
import { createRoleSchema, roleIdParamSchema, updateRoleSchema } from './role.validators.js';

const router = express.Router();

router.use(authenticate('staff'));

router.get('/permissions', authorize(PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_VIEW), (_req, res) => {
  return sendSuccess(res, getPermissionCatalog());
});

router.get(
  '/roles',
  authorize(PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_VIEW),
  async (_req, res, next) => {
    try {
      const roles = await listRoles();
      return sendSuccess(res, roles);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/roles/:id',
  authorize(PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_VIEW),
  validate({ params: roleIdParamSchema }),
  async (req, res, next) => {
    try {
      const role = await getRoleById(req.params.id);
      return sendSuccess(res, role);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/roles',
  authorize(PERMISSIONS.ROLES_MANAGE),
  validate({ body: createRoleSchema }),
  async (req, res, next) => {
    try {
      const role = await createRole(req.body, req.auth.userId, extractRequestAuditMeta(req));
      return sendSuccess(res, role, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/roles/:id',
  authorize(PERMISSIONS.ROLES_MANAGE),
  validate({ params: roleIdParamSchema, body: updateRoleSchema }),
  async (req, res, next) => {
    try {
      const role = await updateRole(
        req.params.id,
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, role);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/roles/:id',
  authorize(PERMISSIONS.ROLES_MANAGE),
  validate({ params: roleIdParamSchema }),
  async (req, res, next) => {
    try {
      await deleteRole(req.params.id, req.auth.userId, extractRequestAuditMeta(req));
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  }
);

export const roleRoutes = router;
