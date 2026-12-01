import { describe, expect, it } from 'vitest';
import { normalizeEgyptianMobile } from '../../src/shared/validators/egyptianPhone.js';

describe('Egyptian Mobile Phone Validator & Normalizer', () => {
  it('accepts local 11-digit numbers across all 4 carriers and normalizes to +20', () => {
    for (const num of ['01012345678', '01112345678', '01212345678', '01512345678']) {
      const res = normalizeEgyptianMobile(num);
      expect(res.valid).toBe(true);
      expect(res.e164).toBe(`+2${num}`);
      expect(res.local).toBe(num);
    }
  });

  it('normalizes +20, 0020, 20 prefixes, spaces, dashes, and Arabic-Indic digits', () => {
    expect(normalizeEgyptianMobile('+20 101-234-5678').e164).toBe('+201012345678');
    expect(normalizeEgyptianMobile('00201112345678').e164).toBe('+201112345678');
    expect(normalizeEgyptianMobile('201212345678').e164).toBe('+201212345678');
    expect(normalizeEgyptianMobile('٠١٥١٢٣٤٥٦٧٨').e164).toBe('+201512345678');
  });

  it('rejects invalid carrier prefixes, landlines, and wrong lengths', () => {
    expect(normalizeEgyptianMobile('01312345678').valid).toBe(false);
    expect(normalizeEgyptianMobile('0223456789').valid).toBe(false);
    expect(normalizeEgyptianMobile('0101234567').valid).toBe(false);
    expect(normalizeEgyptianMobile('010123456789').valid).toBe(false);
  });
});
