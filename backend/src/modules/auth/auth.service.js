import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  ACCOUNT_TYPES,
  AUTH_SECURITY,
  REFRESH_COOKIE_NAMES,
} from '../../config/constants.js';
import { env } from '../../config/env.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { invalidateAuthCache } from '../../shared/middleware/authenticate.js';
import { recordActivity } from '../audit/audit.service.js';
import { notifyUser } from '../notifications/notifications.service.js';
import {
  assertNationalIdMatchesIdentity,
  buildFullName,
  createPerson,
} from '../people/people.service.js';
import { Person } from '../people/person.model.js';
import { User } from '../users/user.model.js';
import { assertPasswordPolicy, hashPassword, verifyPassword } from './password.utils.js';
import { RefreshToken } from './refreshToken.model.js';

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateAccessToken(user) {
  const expiresIn =
    user.accountType === ACCOUNT_TYPES.STAFF
      ? env.JWT_ACCESS_EXPIRES_STAFF
      : env.JWT_ACCESS_EXPIRES_CITIZEN;

  return jwt.sign(
    {
      sub: String(user._id),
      aud: user.accountType,
      tv: user.security?.tokenVersion ?? 1,
      jti: crypto.randomUUID(),
    },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      expiresIn,
    }
  );
}

function getRefreshExpiresAt(accountType) {
  const now = Date.now();
  if (accountType === ACCOUNT_TYPES.STAFF) {
    return new Date(now + env.REFRESH_TOKEN_HOURS_STAFF * 60 * 60 * 1000);
  }
  return new Date(now + env.REFRESH_TOKEN_DAYS_CITIZEN * 24 * 60 * 60 * 1000);
}

async function issueRefreshTokenRecord(user, familyId, auditMeta, session) {
  const rawRefreshToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = getRefreshExpiresAt(user.accountType);

  const [tokenDoc] = await RefreshToken.create(
    [
      {
        userId: user._id,
        tokenHash: hashToken(rawRefreshToken),
        familyId,
        accountType: user.accountType,
        expiresAt,
        ip: auditMeta.ip ?? null,
        userAgent: auditMeta.userAgent ?? null,
      },
    ],
    { session }
  );

  return { rawRefreshToken, tokenDoc, expiresAt };
}

function buildAuthUserPayload(user, person) {
  const permissionsSet = new Set();
  const roles = [];

  if (Array.isArray(user.roles)) {
    for (const role of user.roles) {
      if (role && typeof role === 'object' && role.code) {
        roles.push({ id: String(role._id), code: role.code, name: role.name });
        for (const p of role.permissions || []) {
          permissionsSet.add(p);
        }
      }
    }
  }

  return {
    id: String(user._id),
    accountType: user.accountType,
    username: user.username || null,
    email: user.email || null,
    mustChangePassword: Boolean(user.security?.mustChangePassword),
    identityVerification: user.identityVerification || null,
    preferences: user.preferences,
    roles,
    permissions: [...permissionsSet],
    person: person
      ? {
          id: String(person._id),
          personNumber: person.personNumber,
          nationalId: person.nationalId,
          name: person.name,
          nameEn: person.nameEn || null,
          fullName: buildFullName(person.name),
          fullNameEn: person.nameEn ? buildFullName(person.nameEn) : null,
          dateOfBirth: person.dateOfBirth
            ? new Date(person.dateOfBirth).toISOString().slice(0, 10)
            : null,
          gender: person.gender,
          phone: person.phone,
          address: person.address,
        }
      : null,
  };
}

export function getCookieOptions(accountType, expiresAt) {
  const isProdOrStaging = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
  const sameSite = env.COOKIE_SAME_SITE || (isProdOrStaging ? 'none' : 'strict');
  const secure = isProdOrStaging || sameSite === 'none';

  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/api/v1/auth',
    expires: expiresAt,
    cookieName: REFRESH_COOKIE_NAMES[accountType],
  };
}

/**
 * T11: Self-registers an Egyptian citizen (creates or safely links Person + Citizen User).
 */
export async function registerCitizen(input, auditMeta) {
  assertPasswordPolicy(input.password, {
    isStaff: false,
    nationalId: input.nationalId,
  });

  const passwordHash = await hashPassword(input.password);

  return withTransaction(async (session) => {
    assertNationalIdMatchesIdentity({
      nationalId: input.nationalId,
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
    });

    const existingEmailUser = await User.findOne({
      email: input.email,
      accountType: ACCOUNT_TYPES.CITIZEN,
    })
      .session(session)
      .lean();
    if (existingEmailUser) {
      throw new AppError(409, ERROR_CODES.EMAIL_EXISTS, 'Email address is already registered');
    }

    let person = await Person.findOne({ nationalId: input.nationalId }).session(session);
    if (person) {
      if (person.isArchived) {
        throw new AppError(403, ERROR_CODES.PERSON_ARCHIVED, 'Identity record is archived');
      }

      const existingCitizen = await User.findOne({
        personId: person._id,
        accountType: ACCOUNT_TYPES.CITIZEN,
      })
        .session(session)
        .lean();

      if (existingCitizen) {
        throw new AppError(
          409,
          ERROR_CODES.NATIONAL_ID_ACCOUNT_EXISTS,
          'A citizen account already exists for this National ID'
        );
      }
    } else {
      person = await createPerson(input, null, session);
    }

    const [user] = await User.create(
      [
        {
          personId: person._id,
          accountType: ACCOUNT_TYPES.CITIZEN,
          email: input.email,
          passwordHash,
          isActive: true,
          security: {
            tokenVersion: 1,
            lastLoginAt: new Date(),
          },
        },
      ],
      { session }
    );

    const familyId = crypto.randomUUID();
    const { rawRefreshToken, expiresAt } = await issueRefreshTokenRecord(
      user,
      familyId,
      auditMeta,
      session
    );
    const accessToken = generateAccessToken(user);

    await recordActivity(
      {
        actorUserId: user._id,
        actorAccountType: 'citizen',
        action: 'auth.citizen_registered',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: `تسجيل حساب مواطن جديد (${person.personNumber})`,
          en: `Citizen registered account (Person #${person.personNumber})`,
        },
        meta: auditMeta,
      },
      session
    );

    return {
      accessToken,
      rawRefreshToken,
      expiresAt,
      accountType: ACCOUNT_TYPES.CITIZEN,
      user: buildAuthUserPayload(user, person),
    };
  });
}

async function performLogin({ user, password, expectedAccountType, auditMeta }) {
  if (!user || user.isArchived) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Invalid credentials');
  }

  if (!user.isActive) {
    throw new AppError(403, ERROR_CODES.ACCOUNT_INACTIVE, 'Account is frozen or inactive');
  }

  const lockedUntil = user.security?.lockedUntil ? new Date(user.security.lockedUntil) : null;
  if (lockedUntil && lockedUntil.getTime() > Date.now()) {
    throw new AppError(
      403,
      ERROR_CODES.ACCOUNT_LOCKED,
      'Account temporarily locked due to failed attempts'
    );
  }

  const isPasswordValid = await verifyPassword(user.passwordHash, password);
  if (!isPasswordValid) {
    const failedCount = (user.security?.failedLoginCount ?? 0) + 1;
    const update = { 'security.failedLoginCount': failedCount };
    if (failedCount >= AUTH_SECURITY.MAX_FAILED_LOGINS) {
      update['security.lockedUntil'] = new Date(
        Date.now() + AUTH_SECURITY.LOCKOUT_MINUTES * 60 * 1000
      );
    }

    await User.updateOne({ _id: user._id }, { $set: update });

    await recordActivity({
      actorUserId: user._id,
      actorAccountType: expectedAccountType,
      action: 'auth.login_failed',
      entityType: 'User',
      entityId: user._id,
      summary: {
        ar: 'محاولة تسجيل دخول فاشلة',
        en: 'Failed login attempt',
      },
      meta: auditMeta,
    });

    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Invalid credentials');
  }

  return withTransaction(async (session) => {
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          'security.failedLoginCount': 0,
          'security.lockedUntil': null,
          'security.lastLoginAt': new Date(),
        },
      },
      { session }
    );

    const familyId = crypto.randomUUID();
    const { rawRefreshToken, expiresAt } = await issueRefreshTokenRecord(
      user,
      familyId,
      auditMeta,
      session
    );

    const accessToken = generateAccessToken(user);

    await recordActivity(
      {
        actorUserId: user._id,
        actorAccountType: expectedAccountType,
        action: 'auth.login_success',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: 'تسجيل دخول ناجح',
          en: 'Successful login',
        },
        meta: auditMeta,
      },
      session
    );

    const person = await Person.findById(user.personId).session(session).lean();

    return {
      accessToken,
      rawRefreshToken,
      expiresAt,
      accountType: user.accountType,
      user: buildAuthUserPayload(user, person),
    };
  });
}

export async function loginCitizen({ nationalId, password }, auditMeta) {
  const person = await Person.findOne({ nationalId }).lean();
  if (!person) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Invalid credentials');
  }

  const user = await User.findOne({
    personId: person._id,
    accountType: ACCOUNT_TYPES.CITIZEN,
  }).select('+passwordHash');

  return performLogin({
    user,
    password,
    expectedAccountType: ACCOUNT_TYPES.CITIZEN,
    auditMeta,
  });
}

export async function loginStaff({ username, password }, auditMeta) {
  const user = await User.findOne({
    username,
    accountType: ACCOUNT_TYPES.STAFF,
  })
    .select('+passwordHash')
    .populate({ path: 'roles', select: 'code name permissions' });

  return performLogin({
    user,
    password,
    expectedAccountType: ACCOUNT_TYPES.STAFF,
    auditMeta,
  });
}

export async function refreshSession(rawToken, auditMeta) {
  if (!rawToken) {
    throw new AppError(401, ERROR_CODES.REFRESH_EXPIRED, 'Refresh token missing');
  }

  const tokenHash = hashToken(rawToken);
  const tokenRecord = await RefreshToken.findOne({ tokenHash });

  if (!tokenRecord) {
    throw new AppError(401, ERROR_CODES.REFRESH_EXPIRED, 'Invalid refresh token');
  }

  // Reuse detection: if an already-rotated token is presented, revoke the entire family
  if (tokenRecord.revokedAt) {
    await RefreshToken.updateMany(
      { familyId: tokenRecord.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await recordActivity({
      actorUserId: tokenRecord.userId,
      actorAccountType: tokenRecord.accountType,
      action: 'security.token_reuse_detected',
      entityType: 'RefreshToken',
      entityId: tokenRecord._id,
      summary: {
        ar: 'اكتشاف محاولة إعادة استخدام رمز تحديث ملغي — تم إيقاف الجلسة',
        en: 'Refresh token reuse detected; session family revoked',
      },
      meta: auditMeta,
    });

    await notifyUser({
      recipientUserId: tokenRecord.userId,
      templateKey: 'security.token_reuse',
      params: {},
      link: '/portal/profile',
    });

    throw new AppError(
      401,
      ERROR_CODES.TOKEN_REUSE_DETECTED,
      'Refresh token reuse detected. Please log in again.',
      { accountType: tokenRecord.accountType }
    );
  }

  if (tokenRecord.expiresAt.getTime() <= Date.now()) {
    throw new AppError(401, ERROR_CODES.REFRESH_EXPIRED, 'Refresh token expired');
  }

  const user = await User.findById(tokenRecord.userId).populate({
    path: 'roles',
    select: 'code name permissions',
  });

  if (!user || user.isArchived || !user.isActive) {
    throw new AppError(403, ERROR_CODES.ACCOUNT_INACTIVE, 'Account is inactive');
  }

  return withTransaction(async (session) => {
    const { rawRefreshToken: nextRaw, tokenDoc: nextDoc, expiresAt } =
      await issueRefreshTokenRecord(user, tokenRecord.familyId, auditMeta, session);

    await RefreshToken.updateOne(
      { _id: tokenRecord._id },
      { $set: { revokedAt: new Date(), replacedByTokenId: nextDoc._id } },
      { session }
    );

    const person = await Person.findById(user.personId).session(session).lean();
    const accessToken = generateAccessToken(user);

    return {
      accessToken,
      rawRefreshToken: nextRaw,
      expiresAt,
      accountType: user.accountType,
      user: buildAuthUserPayload(user, person),
    };
  });
}

export async function logoutSession(rawToken) {
  if (!rawToken) return;
  const tokenRecord = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) }).lean();
  if (!tokenRecord) return;

  await RefreshToken.updateMany(
    { familyId: tokenRecord.familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function logoutAllSessions(userId, accountType, auditMeta) {
  await withTransaction(async (session) => {
    await User.updateOne({ _id: userId }, { $inc: { 'security.tokenVersion': 1 } }, { session });
    await RefreshToken.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session }
    );
    await recordActivity(
      {
        actorUserId: userId,
        actorAccountType: accountType,
        action: 'auth.logout_all',
        entityType: 'User',
        entityId: userId,
        summary: {
          ar: 'تسجيل الخروج من جميع الأجهزة',
          en: 'Logged out from all devices',
        },
        meta: auditMeta,
      },
      session
    );
  });

  invalidateAuthCache(userId);
}

export async function getAuthenticatedProfile(userId) {
  const user = await User.findById(userId)
    .populate({ path: 'roles', select: 'code name permissions' })
    .lean();

  if (!user || user.isArchived) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
  }

  const person = await Person.findById(user.personId).lean();
  return buildAuthUserPayload(user, person);
}

export async function updatePreferences(userId, input) {
  const update = {};
  if (input.language) update['preferences.language'] = input.language;
  if (input.theme) update['preferences.theme'] = input.theme;

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: update },
    { new: true }
  ).lean();

  if (!user) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
  }

  invalidateAuthCache(userId);
  return user.preferences;
}

export async function changePassword(userId, { currentPassword, newPassword }, auditMeta) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || user.isArchived) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
  }

  const validCurrent = await verifyPassword(user.passwordHash, currentPassword);
  if (!validCurrent) {
    throw new AppError(
      400,
      ERROR_CODES.INVALID_CURRENT_PASSWORD,
      'Current password is incorrect'
    );
  }

  const person = await Person.findById(user.personId).lean();
  assertPasswordPolicy(newPassword, {
    isStaff: user.accountType === ACCOUNT_TYPES.STAFF,
    nationalId: person?.nationalId || '',
    username: user.username || '',
  });

  const nextHash = await hashPassword(newPassword);

  await withTransaction(async (session) => {
    user.passwordHash = nextHash;
    user.security.tokenVersion += 1;
    user.security.passwordChangedAt = new Date();
    user.security.mustChangePassword = false;
    await user.save({ session });

    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session }
    );

    await recordActivity(
      {
        actorUserId: user._id,
        actorAccountType: user.accountType,
        action: 'auth.password_changed',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: 'تغيير كلمة المرور',
          en: 'Password changed',
        },
        meta: auditMeta,
      },
      session
    );

    await notifyUser(
      {
        recipientUserId: user._id,
        templateKey: 'security.password_changed',
        params: {},
        link: '/portal/profile',
      },
      session
    );
  });

  invalidateAuthCache(user._id);
}

export async function requestCitizenPasswordReset(email, auditMeta) {
  const user = await User.findOne({
    email,
    accountType: ACCOUNT_TYPES.CITIZEN,
    isActive: true,
    isArchived: false,
  });

  if (!user) {
    // Return silently to prevent email enumeration
    return { requested: true };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  user.security.resetTokenHash = hashToken(rawToken);
  user.security.resetTokenExpiresAt = new Date(
    Date.now() + AUTH_SECURITY.PASSWORD_RESET_MINUTES * 60 * 1000
  );
  await user.save();

  await recordActivity({
    actorUserId: user._id,
    actorAccountType: 'citizen',
    action: 'auth.password_reset_requested',
    entityType: 'User',
    entityId: user._id,
    summary: {
      ar: 'طلب إعادة تعيين كلمة المرور',
      en: 'Requested password reset',
    },
    meta: auditMeta,
  });

  // In non-production dev/demo environments, expose token so developer/tester can test without SMTP
  return env.NODE_ENV === 'development' || env.NODE_ENV === 'test'
    ? { requested: true, devResetToken: rawToken }
    : { requested: true };
}

export async function resetCitizenPassword({ token, newPassword }, auditMeta) {
  const tokenHash = hashToken(token);
  const user = await User.findOne({
    accountType: ACCOUNT_TYPES.CITIZEN,
    'security.resetTokenHash': tokenHash,
    'security.resetTokenExpiresAt': { $gt: new Date() },
  }).select('+security.resetTokenHash +security.resetTokenExpiresAt');

  if (!user || user.isArchived || !user.isActive) {
    throw new AppError(400, ERROR_CODES.RESET_TOKEN_INVALID, 'Reset token is invalid or expired');
  }

  const person = await Person.findById(user.personId).lean();
  assertPasswordPolicy(newPassword, {
    isStaff: false,
    nationalId: person?.nationalId || '',
  });

  const nextHash = await hashPassword(newPassword);

  await withTransaction(async (session) => {
    user.passwordHash = nextHash;
    user.security.resetTokenHash = null;
    user.security.resetTokenExpiresAt = null;
    user.security.tokenVersion += 1;
    user.security.passwordChangedAt = new Date();
    user.security.failedLoginCount = 0;
    user.security.lockedUntil = null;
    await user.save({ session });

    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session }
    );

    await recordActivity(
      {
        actorUserId: user._id,
        actorAccountType: 'citizen',
        action: 'auth.password_reset_completed',
        entityType: 'User',
        entityId: user._id,
        summary: {
          ar: 'تمت إعادة تعيين كلمة المرور بنجاح',
          en: 'Password reset completed',
        },
        meta: auditMeta,
      },
      session
    );
  });

  invalidateAuthCache(user._id);
  return { reset: true };
}
