import { ACCOUNT_TYPES, REFRESH_COOKIE_NAMES } from '../../config/constants.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { sendSuccess } from '../../shared/utils/response.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  changePassword,
  getAuthenticatedProfile,
  getCookieOptions,
  loginCitizen,
  loginStaff,
  logoutAllSessions,
  logoutSession,
  refreshSession,
  registerCitizen,
  requestCitizenPasswordReset,
  resetCitizenPassword,
  updatePreferences,
} from './auth.service.js';

function attachRefreshCookie(res, accountType, rawRefreshToken, expiresAt) {
  const { cookieName, ...options } = getCookieOptions(accountType, expiresAt);
  res.cookie(cookieName, rawRefreshToken, options);
}

function clearRefreshCookies(res, targetAudience = null) {
  const audiences = targetAudience
    ? [targetAudience]
    : [ACCOUNT_TYPES.CITIZEN, ACCOUNT_TYPES.STAFF];

  for (const aud of audiences) {
    const { cookieName, ...options } = getCookieOptions(aud, new Date(0));
    res.clearCookie(cookieName, { ...options, expires: undefined });
  }
}

function assertCsrfHeader(req) {
  if (req.headers['x-requested-with'] !== 'dvld-web') {
    throw new AppError(403, ERROR_CODES.CSRF_HEADER_REQUIRED, 'Missing required CSRF header');
  }
}

function resolveRefreshTokenFromRequest(req) {
  const hint = req.query.audience || req.body?.audience;
  if (hint === ACCOUNT_TYPES.STAFF) {
    return {
      audience: ACCOUNT_TYPES.STAFF,
      rawToken: req.cookies?.[REFRESH_COOKIE_NAMES[ACCOUNT_TYPES.STAFF]],
    };
  }
  if (hint === ACCOUNT_TYPES.CITIZEN) {
    return {
      audience: ACCOUNT_TYPES.CITIZEN,
      rawToken: req.cookies?.[REFRESH_COOKIE_NAMES[ACCOUNT_TYPES.CITIZEN]],
    };
  }

  const citizenToken = req.cookies?.[REFRESH_COOKIE_NAMES[ACCOUNT_TYPES.CITIZEN]];
  if (citizenToken) {
    return { audience: ACCOUNT_TYPES.CITIZEN, rawToken: citizenToken };
  }

  const staffToken = req.cookies?.[REFRESH_COOKIE_NAMES[ACCOUNT_TYPES.STAFF]];
  if (staffToken) {
    return { audience: ACCOUNT_TYPES.STAFF, rawToken: staffToken };
  }

  return { audience: null, rawToken: null };
}

export async function handleCitizenRegister(req, res, next) {
  try {
    const result = await registerCitizen(req.body, extractRequestAuditMeta(req));
    attachRefreshCookie(res, result.accountType, result.rawRefreshToken, result.expiresAt);
    return sendSuccess(res, { accessToken: result.accessToken, user: result.user }, 201);
  } catch (err) {
    return next(err);
  }
}

export async function handleCitizenLogin(req, res, next) {
  try {
    const result = await loginCitizen(req.body, extractRequestAuditMeta(req));
    attachRefreshCookie(res, result.accountType, result.rawRefreshToken, result.expiresAt);
    return sendSuccess(res, { accessToken: result.accessToken, user: result.user });
  } catch (err) {
    return next(err);
  }
}

export async function handleStaffLogin(req, res, next) {
  try {
    const result = await loginStaff(req.body, extractRequestAuditMeta(req));
    attachRefreshCookie(res, result.accountType, result.rawRefreshToken, result.expiresAt);
    return sendSuccess(res, { accessToken: result.accessToken, user: result.user });
  } catch (err) {
    return next(err);
  }
}

export async function handleRefresh(req, res, next) {
  try {
    assertCsrfHeader(req);
    const { audience, rawToken } = resolveRefreshTokenFromRequest(req);
    try {
      const result = await refreshSession(rawToken, extractRequestAuditMeta(req));
      attachRefreshCookie(res, result.accountType, result.rawRefreshToken, result.expiresAt);
      return sendSuccess(res, { accessToken: result.accessToken, user: result.user });
    } catch (err) {
      if (err instanceof AppError && err.code === ERROR_CODES.TOKEN_REUSE_DETECTED) {
        clearRefreshCookies(res, err.details?.accountType || audience);
      }
      throw err;
    }
  } catch (err) {
    return next(err);
  }
}

export async function handleLogout(req, res, next) {
  try {
    assertCsrfHeader(req);
    const { audience, rawToken } = resolveRefreshTokenFromRequest(req);
    await logoutSession(rawToken);
    clearRefreshCookies(res, audience);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function handleLogoutAll(req, res, next) {
  try {
    await logoutAllSessions(
      req.auth.userId,
      req.auth.accountType,
      extractRequestAuditMeta(req)
    );
    clearRefreshCookies(res, req.auth.accountType);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function handleGetMe(req, res, next) {
  try {
    const user = await getAuthenticatedProfile(req.auth.userId);
    return sendSuccess(res, user);
  } catch (err) {
    return next(err);
  }
}

export async function handleUpdatePreferences(req, res, next) {
  try {
    const preferences = await updatePreferences(req.auth.userId, req.body);
    return sendSuccess(res, preferences);
  } catch (err) {
    return next(err);
  }
}

export async function handleChangePassword(req, res, next) {
  try {
    await changePassword(req.auth.userId, req.body, extractRequestAuditMeta(req));
    clearRefreshCookies(res, req.auth.accountType);
    return sendSuccess(res, { changed: true });
  } catch (err) {
    return next(err);
  }
}

export async function handleForgotPassword(req, res, next) {
  try {
    const result = await requestCitizenPasswordReset(
      req.body.email,
      extractRequestAuditMeta(req)
    );
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

export async function handleResetPassword(req, res, next) {
  try {
    const result = await resetCitizenPassword(req.body, extractRequestAuditMeta(req));
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}
