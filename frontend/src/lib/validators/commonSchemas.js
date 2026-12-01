import { z } from 'zod';
import { parseEgyptianNationalId } from './egyptianNationalId.js';
import { normalizeEgyptianMobile } from './egyptianPhone.js';

// Flexible bilingual name rule: Arabic OR English letters, spaces, apostrophes, hyphens
const NAME_PART_REGEX = /^[\u0621-\u064A\u0671a-zA-Z\s'-]+$/;

export const namePartSchema = z
  .string()
  .trim()
  .min(2, 'validation:required')
  .max(50, 'validation:maxLength')
  .regex(NAME_PART_REGEX, 'validation:nameLettersOnly');

export const egyptianNationalIdSchema = z
  .string()
  .trim()
  .superRefine((val, ctx) => {
    const parsed = parseEgyptianNationalId(val);
    if (!parsed.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `validation:${parsed.reasonCode}`,
      });
    }
  });

export const egyptianPhoneSchema = z
  .string()
  .trim()
  .superRefine((val, ctx) => {
    const parsed = normalizeEgyptianMobile(val);
    if (!parsed.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'validation:PHONE_INVALID',
      });
    }
  });
