import { ACCOUNT_TYPES, PERMISSIONS } from '../../config/constants.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { invalidateAuthCache } from '../../shared/middleware/authenticate.js';
import { recordActivity } from '../audit/audit.service.js';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { assertPasswordPolicy, hashPassword } from '../auth/password.utils.js';
import { Person } from '../people/person.model.js';
import { buildFullName, maskNationalId, maskPhone } from '../people/people.service.js';
import { Role } from '../roles/role.model.js';
import { User } from './user.model.js';

function formatUserSummary(user, includeSensitivePerson = false) {
  const person = user.personId && typeof user.personId === 'object' ? user.personId : null;
  return {
    id: String(user._id),
    accountType: user.accountType,
    username: user.username || null,
    email: user.email || null,
    isActive: Boolean(user.isActive),
    isArchived: Boolean(user.isArchived),
    mustChangePassword: Boolean(user.security?.mustChangePassword),
    lastLoginAt: user.security?.lastLoginAt || null,
    identityVerification: user.identityVerification || null,
    preferences: user.preferences,
    roles: Array.isArray(user.roles)
      ? user.roles.map((r) =>
          typeof r === 'object' && r.code
            ? { id: String(r._id), code: r.code, name: r.name, permissions: r.permissions }
            : { id: String(r) }
        )
      : [],
    person: person
      ? {
          id: String(person._id),
          personNumber: person.personNumber,
          fullName: buildFullName(person.name),
          nationalId: includeSensitivePerson
            ? person.nationalId
            : maskNationalId(person.nationalId),
          phone: includeSensitivePerson ? person.phone : maskPhone(person.phone),
        }
      : { id: String(user.personId) },
    createdAt: user.createdAt,
  };
}

async function ensureNotLastActiveAdmin(targetUser, session) {
  const adminRole = await Role.findOne({ code: 'system_admin' }).session(session).lean();
  if (!adminRole) return;

  const isTargetAdmin = (targetUser.roles || []).some(
    (roleId) => String(roleId) === String(adminRole._id)
  );
  if (!isTargetAdmin) return;

  const otherActiveAdmins = await User.countDocuments({
    _id: { $ne: targetUser._id },
    accountType: ACCOUNT_TYPES.STAFF,
    isActive: true,
    isArchived: false,
    roles: adminRole._id,
  }).session(session);

  if (otherActiveAdmins === 0) {
    throw new AppError(
      422,
      ERROR_CODES.LAST_ADMIN_PROTECTED,
      'Cannot deactivate or remove the last active system administrator'
    );
  }
}

export async function listUsers({ page, limit, accountType, isActive, q }, permissionsSet) {
  const filter = { isArchived: false };
  if (accountType) filter.accountType = accountType;
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (q) {
    filter.$or = [
      { username: { $regex: q.toLowerCase(), $options: 'i' } },
      { email: { $regex: q.toLowerCase(), $options: 'i' } },
    ];
  }

  const skip = (page - 1) * limit;
  const includeSensitive = permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);

  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'personId', select: 'personNumber nationalId name phone' })
      .populate({ path: 'roles', select: 'code name' })
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    items: items.map((u) => formatUserSummary(u, includeSensitive)),
    total,
  };
}

export async function getUserById(userId, permissionsSet) {
  const user = await User.findById(userId)
    .populate({ path: 'personId', select: 'personNumber nationalId name phone email address' })
    .populate({ path: 'roles', select: 'code name permissions' })
    .lean();

  if (!user || user.isArchived) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
  }

  return formatUserSummary(user, permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE));
}

export async function createStaffUser(input, actorUserId, auditMeta) {
  assertPasswordPolicy(input.temporaryPassword, {
    isStaff: true,
    username: input.username,
  });

  const passwordHash = await hashPassword(input.temporaryPassword);

  return withTransaction(async (session) => {
    const person = await Person.findById(input.personId).session(session);
    if (!person || person.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Linked person record not found');
    }

    const existingStaff = await User.findOne({
      personId: person._id,
      accountType: ACCOUNT_TYPES.STAFF,
    })
      .session(session)
      .lean();

    if (existingStaff) {
      throw new AppError(
        409,
        ERROR_CODES.STAFF_ACCOUNT_ALREADY_EXISTS,
        'This person already has a staff account'
      );
    }

    const existingUsername = await User.findOne({
      username: input.username,
      accountType: ACCOUNT_TYPES.STAFF,
    })
      .session(session)
      .lean();
    if (existingUsername) {
      throw new AppError(409, ERROR_CODES.USERNAME_EXISTS, 'Username is already taken');
    }

    const uniqueRoleIds = [...new Set(input.roleIds)];
    const validRolesCount = await Role.countDocuments({ _id: { $in: uniqueRoleIds } }).session(
      session
    );
    if (validRolesCount !== uniqueRoleIds.length) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'One or more assigned roles do not exist');
    }

    const [created] = await User.create(
      [
        {
          personId: person._id,
          accountType: ACCOUNT_TYPES.STAFF,
          username: input.username,
          email: person.email || undefined,
          passwordHash,
          roles: uniqueRoleIds,
          isActive: input.isActive,
          security: {
            tokenVersion: 1,
            mustChangePassword: true,
          },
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
        action: 'user.created',
        entityType: 'User',
        entityId: created._id,
        summary: {
          ar: `إنشاء حساب موظف جديد (${created.username})`,
          en: `Created staff account (${created.username})`,
        },
        changes: { after: { username: created.username, roles: uniqueRoleIds } },
        meta: auditMeta,
      },
      session
    );

    const populated = await User.findById(created._id)
      .session(session)
      .populate({ path: 'personId', select: 'personNumber nationalId name phone' })
      .populate({ path: 'roles', select: 'code name' })
      .lean();

    return formatUserSummary(populated, false);
  });
}

export async function updateStaffUser(userId, input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user || user.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
    }

    if (String(user._id) === String(actorUserId) && (input.roleIds || input.isActive === false)) {
      throw new AppError(
        422,
        ERROR_CODES.CANNOT_MODIFY_SELF,
        'You cannot modify your own roles or deactivate your own account'
      );
    }

    if (input.roleIds !== undefined) {
      const uniqueRoleIds = [...new Set(input.roleIds)];
      const validRolesCount = await Role.countDocuments({ _id: { $in: uniqueRoleIds } }).session(
        session
      );
      if (validRolesCount !== uniqueRoleIds.length) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'One or more roles do not exist');
      }

      const adminRole = await Role.findOne({ code: 'system_admin' }).session(session).lean();
      if (adminRole && !uniqueRoleIds.some((id) => String(id) === String(adminRole._id))) {
        await ensureNotLastActiveAdmin(user, session);
      }

      user.roles = uniqueRoleIds;
    }

    if (input.username && input.username !== user.username) {
      if (user.accountType !== ACCOUNT_TYPES.STAFF) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Citizens do not have usernames');
      }
      user.username = input.username;
    }

    if (typeof input.isActive === 'boolean' && input.isActive !== user.isActive) {
      if (!input.isActive) {
        await ensureNotLastActiveAdmin(user, session);
        user.security.tokenVersion += 1;
        await RefreshToken.updateMany(
          { userId: user._id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
          { session }
        );
      }
      user.isActive = input.isActive;
    }

    user.updatedBy = actorUserId;
    await user.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'user.updated',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: `تحديث بيانات حساب المستخدم`,
          en: `Updated user account (${user.username || user.email || user._id})`,
        },
        meta: auditMeta,
      },
      session
    );

    invalidateAuthCache(user._id);

    const populated = await User.findById(user._id)
      .session(session)
      .populate({ path: 'personId', select: 'personNumber nationalId name phone' })
      .populate({ path: 'roles', select: 'code name' })
      .lean();

    return formatUserSummary(populated, false);
  });
}

export async function setUserActiveStatus(userId, active, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user || user.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
    }

    if (String(user._id) === String(actorUserId) && !active) {
      throw new AppError(422, ERROR_CODES.CANNOT_MODIFY_SELF, 'Cannot freeze your own account');
    }

    if (!active) {
      await ensureNotLastActiveAdmin(user, session);
      user.security.tokenVersion += 1;
      await RefreshToken.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } },
        { session }
      );
    }

    user.isActive = active;
    user.updatedBy = actorUserId;
    await user.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: active ? 'user.activated' : 'user.deactivated',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: active ? 'تنشيط حساب مستخدم' : 'تجميد حساب مستخدم',
          en: active ? 'Activated user account' : 'Deactivated user account',
        },
        meta: auditMeta,
      },
      session
    );

    invalidateAuthCache(user._id);
    return { id: String(user._id), isActive: user.isActive };
  });
}

export async function resetStaffUserPassword(userId, temporaryPassword, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user || user.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
    }

    assertPasswordPolicy(temporaryPassword, {
      isStaff: user.accountType === ACCOUNT_TYPES.STAFF,
      username: user.username || '',
    });

    user.passwordHash = await hashPassword(temporaryPassword);
    user.security.tokenVersion += 1;
    user.security.mustChangePassword = true;
    user.security.passwordChangedAt = new Date();
    user.security.failedLoginCount = 0;
    user.security.lockedUntil = null;
    user.updatedBy = actorUserId;

    await user.save({ session });
    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session }
    );

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'user.password_reset_by_admin',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: 'إعادة تعيين كلمة مرور مستخدم بواسطة الإدارة',
          en: 'Administrator reset user password',
        },
        meta: auditMeta,
      },
      session
    );

    invalidateAuthCache(user._id);
    return { reset: true };
  });
}

export async function archiveUser(userId, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user || user.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
    }

    if (String(user._id) === String(actorUserId)) {
      throw new AppError(422, ERROR_CODES.CANNOT_MODIFY_SELF, 'Cannot archive your own account');
    }

    await ensureNotLastActiveAdmin(user, session);

    user.isArchived = true;
    user.isActive = false;
    user.security.tokenVersion += 1;
    user.updatedBy = actorUserId;
    await user.save({ session });

    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session }
    );

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'user.archived',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: 'أرشفة حساب مستخدم',
          en: 'Archived user account',
        },
        meta: auditMeta,
      },
      session
    );

    invalidateAuthCache(user._id);
    return { archived: true };
  });
}
