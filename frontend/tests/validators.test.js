import { describe, expect, it } from 'vitest';
import { formatEGP } from '../src/lib/formatters/currency.js';
import { namePartSchema } from '../src/lib/validators/commonSchemas.js';
import { parseEgyptianNationalId } from '../src/lib/validators/egyptianNationalId.js';
import {
  formatMobileForDisplay,
  normalizeEgyptianMobile,
} from '../src/lib/validators/egyptianPhone.js';

describe('Frontend Validators & EGP Formatter', () => {
  it('validates Egyptian National ID and extracts DOB, gender, and governorate', () => {
    const res = parseEgyptianNationalId('29805140101234');
    expect(res.valid).toBe(true);
    expect(res.dateOfBirth).toBe('1998-05-14');
    expect(res.gender).toBe('male');
    expect(res.governorateCode).toBe('01');
  });

  it('normalizes Egyptian mobile numbers and formats display string', () => {
    expect(normalizeEgyptianMobile('+20 101 234 5678').e164).toBe('+201012345678');
    expect(formatMobileForDisplay('+201012345678')).toBe('010 1234 5678');
  });

  it('accepts both Arabic and English names and rejects digits', () => {
    expect(namePartSchema.safeParse('أحمد').success).toBe(true);
    expect(namePartSchema.safeParse('Ahmed').success).toBe(true);
    expect(namePartSchema.safeParse('Ahmed123').success).toBe(false);
  });

  it('formats piasters strictly in EGP without any dollar symbols', () => {
    const en = formatEGP(25000, 'en');
    const ar = formatEGP(25000, 'ar');
    expect(en).toContain('EGP');
    expect(en).not.toContain('$');
    expect(ar).toContain('ج.م.');
    expect(ar).not.toContain('$');
  });
});
