import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

function createLimiter({ windowMs, max }) {
  return rateLimit({
    windowMs,
    max: env.NODE_ENV === 'test' ? 1000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({
        success: false,
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Too many requests, please try again later.',
          requestId: req.requestId,
        },
      });
    },
  });
}

export const loginLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 5,
});

export const registerLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
});

export const passwordResetLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 3,
});

export const uploadLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
});

export const defaultApiLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
});

export const refreshLimiter = createLimiter({
  windowMs: 5 * 60 * 1000,
  max: 40,
});
