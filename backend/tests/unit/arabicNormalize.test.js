import { describe, expect, it } from 'vitest';
import { normalizeSearchName, toAsciiDigits } from '../../src/shared/utils/arabicNormalize.js';
import {
  fourPartNameSchema,
  isFourPartNameLatin,
} from '../../src/shared/validators/commonSchemas.js';

describe('Arabic/English Name & Digit Utilities', () => {
  it('converts Arabic-Indic digits cleanly', () => {
    expect(toAsciiDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
  });

  it('normalizes Arabic variants and lowercases Latin for unified search', () => {
    expect(normalizeSearchName('أحمد إبراهيم   المصرى')).toBe('احمد ابراهيم المصري');
    expect(normalizeSearchName('فاطمة')).toBe('فاطمه');
    expect(normalizeSearchName('Ahmed Mohamed Ali')).toBe('ahmed mohamed ali');
  });

  it('accepts both Arabic and English 4-part names and rejects digits/symbols', () => {
    const arValid = fourPartNameSchema.safeParse({
      first: 'أحمد',
      second: 'محمد',
      third: 'حسن',
      last: 'علي',
    });
    expect(arValid.success).toBe(true);

    const enValid = fourPartNameSchema.safeParse({
      first: 'Ahmed',
      second: 'Mohamed',
      third: 'Hassan',
      last: 'Ali',
    });
    expect(enValid.success).toBe(true);
    expect(isFourPartNameLatin(enValid.data)).toBe(true);

    const invalidDigits = fourPartNameSchema.safeParse({
      first: 'Ahmed1',
      second: 'Mohamed',
      third: 'Hassan',
      last: 'Ali',
    });
    expect(invalidDigits.success).toBe(false);
  });
});
