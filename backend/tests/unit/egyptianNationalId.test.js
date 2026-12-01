import { afterEach, describe, expect, it } from 'vitest';
import { resetClockProvider, setClockProvider } from '../../src/shared/utils/cairoClock.js';
import { parseEgyptianNationalId } from '../../src/shared/validators/egyptianNationalId.js';

describe('Egyptian National ID Validator', () => {
  afterEach(() => {
    resetClockProvider();
  });

  it('parses a valid 1900s male National ID (Cairo)', () => {
    const res = parseEgyptianNationalId('29805140101234');
    expect(res.valid).toBe(true);
    expect(res.normalized).toBe('29805140101234');
    expect(res.dateOfBirth).toBe('1998-05-14');
    expect(res.governorateCode).toBe('01');
    expect(res.gender).toBe('male');
  });

  it('parses a valid 2000s female National ID (Alexandria) with Arabic-Indic digits', () => {
    const res = parseEgyptianNationalId('٣٠٢١١٠٥٠٢٠٠٤٢٧');
    expect(res.valid).toBe(true);
    expect(res.normalized).toBe('30211050200427');
    expect(res.dateOfBirth).toBe('2002-11-05');
    expect(res.governorateCode).toBe('02');
    expect(res.gender).toBe('female');
  });

  it('rejects invalid century digit (must be 2 or 3)', () => {
    const res = parseEgyptianNationalId('19805140101234');
    expect(res.valid).toBe(false);
    expect(res.reasonCode).toBe('NID_CENTURY_INVALID');
  });

  it('rejects impossible calendar date (Feb 30)', () => {
    const res = parseEgyptianNationalId('29802300101234');
    expect(res.valid).toBe(false);
    expect(res.reasonCode).toBe('NID_BIRTHDATE_INVALID');
  });

  it('rejects future birth date relative to Africa/Cairo clock', () => {
    setClockProvider(() => new Date('2025-01-01T12:00:00Z'));
    const res = parseEgyptianNationalId('32601010101234'); // 2026-01-01
    expect(res.valid).toBe(false);
    expect(res.reasonCode).toBe('NID_BIRTHDATE_FUTURE');
  });

  it('rejects unapproved governorate code (99)', () => {
    const res = parseEgyptianNationalId('29805149901234');
    expect(res.valid).toBe(false);
    expect(res.reasonCode).toBe('NID_GOVERNORATE_INVALID');
  });

  it('rejects non-14-digit or alphabetic input', () => {
    expect(parseEgyptianNationalId('2980514010123').valid).toBe(false);
    expect(parseEgyptianNationalId('2980514010123A').valid).toBe(false);
  });
});
