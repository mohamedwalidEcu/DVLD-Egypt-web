import { z } from 'zod';
import { EGYPTIAN_GOVERNORATES, GENDERS, PAGINATION } from '../../config/constants.js';
import { parseEgyptianNationalId } from './egyptianNationalId.js';
import { normalizeEgyptianMobile } from './egyptianPhone.js';

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, 'Invalid resource identifier');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION.DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION.MAX_LIMIT)
    .default(PAGINATION.DEFAULT_LIMIT),
  sort: z.string().trim().optional(),
});

// Approved flexible bilingual name rule (D-25): Arabic OR English (Latin) letters, spaces, apostrophes, hyphens
const NAME_PART_REGEX = /^[\u0621-\u064A\u0671a-zA-Z\s'-]+$/;
const LATIN_ONLY_REGEX = /^[a-zA-Z\s'-]+$/;

export const namePartSchema = z
  .string()
  .trim()
  .min(2, 'Name part must be at least 2 characters')
  .max(50, 'Name part must not exceed 50 characters')
  .regex(NAME_PART_REGEX, 'Name part must contain Arabic or English letters only');

export const fourPartNameSchema = z.object({
  first: namePartSchema,
  second: namePartSchema,
  third: namePartSchema,
  last: namePartSchema,
});

export const latinNamePartSchema = z
  .string()
  .trim()
  .min(2)
  .max(50)
  .regex(LATIN_ONLY_REGEX, 'Latin name must contain English letters only');

export const fourPartLatinNameSchema = z.object({
  first: latinNamePartSchema,
  second: latinNamePartSchema,
  third: latinNamePartSchema,
  last: latinNamePartSchema,
});

export function isFourPartNameLatin(name) {
  return (
    LATIN_ONLY_REGEX.test(name.first) &&
    LATIN_ONLY_REGEX.test(name.second) &&
    LATIN_ONLY_REGEX.test(name.third) &&
    LATIN_ONLY_REGEX.test(name.last)
  );
}

export const nationalIdSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const parsed = parseEgyptianNationalId(val);
    if (!parsed.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: parsed.reasonCode,
      });
      return z.NEVER;
    }
    return parsed.normalized;
  });

export const egyptianPhoneSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const parsed = normalizeEgyptianMobile(val);
    if (!parsed.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: parsed.reasonCode,
      });
      return z.NEVER;
    }
    return parsed.e164;
  });

export const calendarDateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');

export const governorateCodeSchema = z
  .string()
  .trim()
  .refine((code) => Boolean(EGYPTIAN_GOVERNORATES[code]), 'Invalid Egyptian governorate code');

export const genderSchema = z.enum([GENDERS.MALE, GENDERS.FEMALE]);

export const addressSchema = z.object({
  governorateCode: governorateCodeSchema,
  city: z.string().trim().min(2).max(100),
  line: z.string().trim().min(3).max(300),
});

export const localizedTextSchema = z.object({
  ar: z.string().trim().min(1),
  en: z.string().trim().min(1),
});
