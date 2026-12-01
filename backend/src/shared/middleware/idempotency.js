import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const idempotencyRecordSchema = new mongoose.Schema(
  {
    keyHash: { type: String, required: true },
    requestHash: { type: String, required: true },
    statusCode: { type: Number, required: true },
    responseBody: { type: mongoose.Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

idempotencyRecordSchema.index({ keyHash: 1 }, { unique: true });
idempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const IdempotencyRecord =
  mongoose.models.IdempotencyRecord ||
  mongoose.model('IdempotencyRecord', idempotencyRecordSchema);

/**
 * Enforces Idempotency-Key headers on critical mutating endpoints so retries return
 * the cached response instead of creating duplicate applications or payments.
 */
export function requireIdempotency({ required = true } = {}) {
  return async (req, res, next) => {
    const rawKey = req.headers['idempotency-key'];
    if (!rawKey || typeof rawKey !== 'string' || !rawKey.trim()) {
      if (required) {
        return next(
          new AppError(400, ERROR_CODES.IDEMPOTENCY_KEY_REQUIRED, 'Idempotency-Key header required')
        );
      }
      return next();
    }

    const scope = req.auth?.userId || 'anon';
    const keyHash = crypto
      .createHash('sha256')
      .update(`${scope}:${req.method}:${req.baseUrl}${req.path}:${rawKey.trim()}`)
      .digest('hex');

    const requestHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(req.body || {}))
      .digest('hex');

    const existing = await IdempotencyRecord.findOne({ keyHash }).lean();
    if (existing) {
      if (existing.requestHash !== requestHash) {
        return next(
          new AppError(
            409,
            ERROR_CODES.IDEMPOTENCY_CONFLICT,
            'Idempotency-Key reused with a different request payload'
          )
        );
      }
      return res.status(existing.statusCode).json(existing.responseBody);
    }

    // Intercept res.json to persist successful (2xx) responses before transmitting
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        return IdempotencyRecord.create({
          keyHash,
          requestHash,
          statusCode: res.statusCode,
          responseBody: body,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        }).then(
          () => originalJson(body),
          () => originalJson(body)
        );
      }
      return originalJson(body);
    };

    return next();
  };
}
