import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

/**
 * Enforces staff RBAC permission keys and blocks access if temporary password change is pending.
 */
export function authorize(...requiredPermissions) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required'));
    }

    if (req.auth.mustChangePassword) {
      return next(
        new AppError(
          403,
          ERROR_CODES.PASSWORD_CHANGE_REQUIRED,
          'You must change your temporary password before accessing staff resources'
        )
      );
    }

    if (requiredPermissions.length === 0) {
      return next();
    }

    const hasAny = requiredPermissions.some((perm) => req.auth.permissions.has(perm));
    if (!hasAny) {
      return next(
        new AppError(403, ERROR_CODES.FORBIDDEN, 'Insufficient permissions for this action')
      );
    }

    return next();
  };
}
