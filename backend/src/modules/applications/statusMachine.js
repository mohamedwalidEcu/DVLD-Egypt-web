import {
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  FINAL_APPLICATION_STATUSES,
} from '../../config/constants.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';

/**
 * Valid transitions for the 7-state application workflow (Approved D-04).
 */
export const ALLOWED_TRANSITIONS = Object.freeze({
  [APPLICATION_STATUS.PENDING_PAYMENT]: [
    APPLICATION_STATUS.SUBMITTED,
    APPLICATION_STATUS.IN_PROGRESS,
    APPLICATION_STATUS.CANCELLED,
  ],
  [APPLICATION_STATUS.SUBMITTED]: [
    APPLICATION_STATUS.IN_PROGRESS,
    APPLICATION_STATUS.READY_FOR_ISSUANCE,
    APPLICATION_STATUS.REJECTED,
    APPLICATION_STATUS.CANCELLED,
  ],
  [APPLICATION_STATUS.IN_PROGRESS]: [
    APPLICATION_STATUS.READY_FOR_ISSUANCE,
    APPLICATION_STATUS.COMPLETED,
    APPLICATION_STATUS.REJECTED,
    APPLICATION_STATUS.CANCELLED,
  ],
  [APPLICATION_STATUS.READY_FOR_ISSUANCE]: [
    APPLICATION_STATUS.COMPLETED,
    APPLICATION_STATUS.REJECTED,
    APPLICATION_STATUS.CANCELLED,
  ],
  [APPLICATION_STATUS.COMPLETED]: [],
  [APPLICATION_STATUS.CANCELLED]: [],
  [APPLICATION_STATUS.REJECTED]: [],
});

export function isFinalStatus(status) {
  return FINAL_APPLICATION_STATUSES.includes(status);
}

export function assertValidTransition(fromStatus, toStatus) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    throw new AppError(
      409,
      ERROR_CODES.INVALID_STATUS_TRANSITION,
      `Application status cannot transition from ${fromStatus} to ${toStatus}`
    );
  }
}

/**
 * Maps the 7 granular web statuses back to the original 3-state PDF model (New, Cancelled, Completed).
 */
export function toOriginalApplicationStatus(status) {
  if (status === APPLICATION_STATUS.COMPLETED) return 'Completed';
  if (status === APPLICATION_STATUS.CANCELLED || status === APPLICATION_STATUS.REJECTED) {
    return 'Cancelled';
  }
  return 'New';
}

/**
 * Determines the target status when an employee approves a submitted application.
 * Services requiring sequential tests move to 'in_progress'; direct services move to 'ready_for_issuance'.
 */
export function getApprovalTargetStatus(applicationTypeCode) {
  if (
    applicationTypeCode === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE ||
    applicationTypeCode === APPLICATION_TYPE_CODES.RENEW_LICENSE
  ) {
    return APPLICATION_STATUS.IN_PROGRESS;
  }
  return APPLICATION_STATUS.READY_FOR_ISSUANCE;
}

export function applyStatusTransition(applicationDoc, toStatus, actorUserId = null, reason = null) {
  const fromStatus = applicationDoc.status;
  assertValidTransition(fromStatus, toStatus);

  const now = new Date();
  applicationDoc.status = toStatus;
  applicationDoc.lastStatusDate = now;
  applicationDoc.statusHistory.push({
    from: fromStatus,
    to: toStatus,
    at: now,
    by: actorUserId,
    reason,
  });

  if (isFinalStatus(toStatus)) {
    applicationDoc.activeKey = undefined;
  }

  return applicationDoc;
}
