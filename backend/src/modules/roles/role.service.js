import { ALL_PERMISSION_KEYS, PERMISSIONS } from '../../config/constants.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { clearAuthCache } from '../../shared/middleware/authenticate.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { recordActivity } from '../audit/audit.service.js';
import { User } from '../users/user.model.js';
import { Role } from './role.model.js';

export function getPermissionCatalog() {
  return ALL_PERMISSION_KEYS.map((key) => {
    const [group] = key.split('.');
    return { key, group };
  });
}

export async function listRoles() {
  const roles = await Role.find().sort({ isSystem: -1, code: 1 }).lean();
  return roles.map(formatRole);
}

export async function getRoleById(roleId) {
  const role = await Role.findById(roleId).lean();
  if (!role) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Role not found');
  }
  return formatRole(role);
}

export async function createRole(input, actorUserId, auditMeta) {
  const uniquePermissions = [...new Set(input.permissions)];

  return withTransaction(async (session) => {
    const existing = await Role.findOne({ code: input.code }).session(session).lean();
    if (existing) {
      throw new AppError(409, ERROR_CODES.ROLE_CODE_EXISTS, 'Role code already exists');
    }

    const [role] = await Role.create(
      [
        {
          code: input.code,
          name: input.name,
          description: input.description,
          permissions: uniquePermissions,
          isSystem: false,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        },
      ],
      { session }
    );

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'role.created',
        entityType: 'Role',
        entityId: role._id,
        summary: {
          ar: `إنشاء دور وظيفي جديد (${role.code})`,
          en: `Created role (${role.code})`,
        },
        changes: { after: { code: role.code, permissions: role.permissions } },
        meta: auditMeta,
      },
      session
    );

    return formatRole(role);
  });
}

export async function updateRole(roleId, input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const role = await Role.findById(roleId).session(session);
    if (!role) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Role not found');
    }

    const previousPermissions = [...role.permissions];

    if (input.permissions !== undefined) {
      const nextPerms = [...new Set(input.permissions)];
      // Protect system_admin from losing critical user/role management permissions
      if (
        role.code === 'system_admin' &&
        (!nextPerms.includes(PERMISSIONS.USERS_MANAGE) ||
          !nextPerms.includes(PERMISSIONS.ROLES_MANAGE))
      ) {
        throw new AppError(
          422,
          ERROR_CODES.SYSTEM_ROLE_PROTECTED,
          'system_admin must retain users.manage and roles.manage permissions'
        );
      }
      role.permissions = nextPerms;
    }

    if (input.name) role.name = input.name;
    if (input.description) role.description = input.description;
    role.updatedBy = actorUserId;

    await role.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'role.updated',
        entityType: 'Role',
        entityId: role._id,
        summary: {
          ar: `تحديث صلاحيات الدور (${role.code})`,
          en: `Updated role (${role.code})`,
        },
        changes: {
          before: { permissions: previousPermissions },
          after: { permissions: role.permissions },
        },
        meta: auditMeta,
      },
      session
    );

    clearAuthCache();
    return formatRole(role);
  });
}

export async function deleteRole(roleId, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const role = await Role.findById(roleId).session(session);
    if (!role) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Role not found');
    }

    if (role.isSystem) {
      throw new AppError(
        422,
        ERROR_CODES.SYSTEM_ROLE_PROTECTED,
        'Built-in system roles cannot be deleted'
      );
    }

    const assignedCount = await User.countDocuments({ roles: role._id, isArchived: false }).session(
      session
    );
    if (assignedCount > 0) {
      throw new AppError(
        409,
        ERROR_CODES.SYSTEM_ROLE_PROTECTED,
        'Cannot delete a role currently assigned to active staff accounts'
      );
    }

    await Role.deleteOne({ _id: role._id }, { session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'role.deleted',
        entityType: 'Role',
        entityId: role._id,
        summary: {
          ar: `حذف الدور (${role.code})`,
          en: `Deleted role (${role.code})`,
        },
        meta: auditMeta,
      },
      session
    );

    clearAuthCache();
    return { deleted: true };
  });
}

function formatRole(role) {
  return {
    id: String(role._id),
    code: role.code,
    name: role.name,
    description: role.description,
    permissions: role.permissions,
    isSystem: Boolean(role.isSystem),
  };
}
