import { ActivityLog } from './activityLog.model.js';

function maskSensitiveFields(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(maskSensitiveFields);

  const masked = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key === 'password' || key === 'passwordHash' || key === 'resetTokenHash') {
      masked[key] = '[REDACTED]';
    } else if (key === 'nationalId' && typeof value === 'string' && value.length === 14) {
      masked[key] = `${value.slice(0, 7)}*****${value.slice(12)}`;
    } else if (key === 'phone' && typeof value === 'string' && value.length > 6) {
      masked[key] = `${value.slice(0, 6)}****${value.slice(-3)}`;
    } else if (key === 'email' && typeof value === 'string' && value.includes('@')) {
      const [local, domain] = value.split('@');
      masked[key] = `${local.slice(0, 2)}***@${domain}`;
    } else if (value && typeof value === 'object') {
      masked[key] = maskSensitiveFields(value);
    } else {
      masked[key] = value;
    }
  }
  return masked;
}

/**
 * Appends an immutable activity log record (optionally inside an active MongoDB session).
 */
export async function recordActivity(
  {
    actorUserId = null,
    actorAccountType = 'system',
    action,
    entityType,
    entityId = null,
    summary = { ar: '', en: '' },
    changes = null,
    meta = {},
  },
  session = null
) {
  const doc = {
    actorUserId,
    actorAccountType,
    action,
    entityType,
    entityId,
    summary,
    changes: changes ? maskSensitiveFields(changes) : null,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    requestId: meta.requestId ?? null,
    at: new Date(),
  };

  if (session) {
    await ActivityLog.create([doc], { session });
  } else {
    await ActivityLog.create(doc);
  }
}

export function extractRequestAuditMeta(req) {
  return {
    ip: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.headers['user-agent'] || null,
    requestId: req.requestId || null,
  };
}
