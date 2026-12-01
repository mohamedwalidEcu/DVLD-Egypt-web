import jwt from 'jsonwebtoken';
import { AUTH_SECURITY } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { User } from '../../modules/users/user.model.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

// Short-lived per-user auth cache (30s) trading one lean lookup for instant freeze/role updates
const authUserCache = new Map();

export function invalidateAuthCache(userId) {
  if (userId) {
    authUserCache.delete(String(userId));
  }
}

export function clearAuthCache() {
  authUserCache.clear();
}

async function loadAuthenticatedUser(userId) {
  const key = String(userId);
  const cached = authUserCache.get(key);
  const now = Date.now();

  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const user = await User.findById(key)
    .select('_id personId accountType username email isActive isArchived security roles preferences')
    .populate({ path: 'roles', select: 'code name permissions' })
    .lean();

  if (user) {
    authUserCache.set(key, {
      user,
      expiresAt: now + AUTH_SECURITY.USER_CACHE_TTL_MS,
    });
  }

  return user;
}

/**
 * Verifies JWT signature, expiration, and expected audience ('citizen' or 'staff'),
 * or allows any valid audience when expectedAudience is omitted.
 */
export function authenticate(expectedAudience = undefined) {
  return async (req, _res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return next(new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication token missing'));
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        return next(new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication token missing'));
      }

      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
      });

      if (expectedAudience && payload.aud !== expectedAudience) {
        return next(
          new AppError(403, ERROR_CODES.FORBIDDEN, 'Token audience not permitted for this route')
        );
      }

      const user = await loadAuthenticatedUser(payload.sub);
      if (!user || user.isArchived || !user.isActive) {
        return next(new AppError(403, ERROR_CODES.ACCOUNT_INACTIVE, 'Account is inactive or unavailable'));
      }

      const lockedUntil = user.security?.lockedUntil ? new Date(user.security.lockedUntil) : null;
      if (lockedUntil && lockedUntil.getTime() > Date.now()) {
        return next(new AppError(403, ERROR_CODES.ACCOUNT_LOCKED, 'Account is temporarily locked'));
      }

      const currentVersion = user.security?.tokenVersion ?? 1;
      if (payload.tv !== currentVersion) {
        return next(new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Session has been revoked'));
      }

      const permissions = new Set();
      if (Array.isArray(user.roles)) {
        for (const role of user.roles) {
          if (Array.isArray(role?.permissions)) {
            for (const perm of role.permissions) {
              permissions.add(perm);
            }
          }
        }
      }

      req.auth = {
        userId: String(user._id),
        personId: String(user.personId),
        accountType: user.accountType,
        mustChangePassword: Boolean(user.security?.mustChangePassword),
        permissions,
        roles: (user.roles || []).map((r) => ({ id: String(r._id), code: r.code, name: r.name })),
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
