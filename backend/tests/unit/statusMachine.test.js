import { describe, expect, it } from 'vitest';
import { APPLICATION_STATUS, APPLICATION_TYPE_CODES } from '../../src/config/constants.js';
import { calculateAgeInCairo } from '../../src/modules/applications/eligibilityEngine.js';
import {
  applyStatusTransition,
  assertValidTransition,
  getApprovalTargetStatus,
  toOriginalApplicationStatus,
} from '../../src/modules/applications/statusMachine.js';

describe('Application Status Machine & Age Calculator', () => {
  it('allows valid 7-state transitions and maps cleanly to Original 3-state PDF model', () => {
    expect(() =>
      assertValidTransition(APPLICATION_STATUS.PENDING_PAYMENT, APPLICATION_STATUS.SUBMITTED)
    ).not.toThrow();
    expect(() =>
      assertValidTransition(APPLICATION_STATUS.SUBMITTED, APPLICATION_STATUS.IN_PROGRESS)
    ).not.toThrow();
    expect(() =>
      assertValidTransition(APPLICATION_STATUS.IN_PROGRESS, APPLICATION_STATUS.READY_FOR_ISSUANCE)
    ).not.toThrow();

    expect(toOriginalApplicationStatus(APPLICATION_STATUS.PENDING_PAYMENT)).toBe('New');
    expect(toOriginalApplicationStatus(APPLICATION_STATUS.IN_PROGRESS)).toBe('New');
    expect(toOriginalApplicationStatus(APPLICATION_STATUS.CANCELLED)).toBe('Cancelled');
    expect(toOriginalApplicationStatus(APPLICATION_STATUS.REJECTED)).toBe('Cancelled');
    expect(toOriginalApplicationStatus(APPLICATION_STATUS.COMPLETED)).toBe('Completed');
  });

  it('rejects invalid state transitions and unsets activeKey on final states', () => {
    expect(() =>
      assertValidTransition(APPLICATION_STATUS.PENDING_PAYMENT, APPLICATION_STATUS.COMPLETED)
    ).toThrow();
    expect(() =>
      assertValidTransition(APPLICATION_STATUS.COMPLETED, APPLICATION_STATUS.SUBMITTED)
    ).toThrow();

    const mockDoc = {
      status: APPLICATION_STATUS.SUBMITTED,
      lastStatusDate: new Date(),
      statusHistory: [],
      activeKey: 'NLL:1:3',
    };
    applyStatusTransition(mockDoc, APPLICATION_STATUS.REJECTED, 'staff-1', 'Incomplete docs');
    expect(mockDoc.status).toBe(APPLICATION_STATUS.REJECTED);
    expect(mockDoc.activeKey).toBeUndefined();
  });

  it('routes test-requiring services to in_progress and direct services to ready_for_issuance', () => {
    expect(getApprovalTargetStatus(APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE)).toBe(
      APPLICATION_STATUS.IN_PROGRESS
    );
    expect(getApprovalTargetStatus(APPLICATION_TYPE_CODES.RENEW_LICENSE)).toBe(
      APPLICATION_STATUS.IN_PROGRESS
    );
    expect(getApprovalTargetStatus(APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE)).toBe(
      APPLICATION_STATUS.READY_FOR_ISSUANCE
    );
  });

  it('calculates exact age in Africa/Cairo timezone', () => {
    const dob = new Date('2000-06-15T00:00:00Z');
    expect(calculateAgeInCairo(dob, new Date('2021-06-14T12:00:00Z'))).toBe(20);
    expect(calculateAgeInCairo(dob, new Date('2021-06-15T12:00:00Z'))).toBe(21);
  });
});
