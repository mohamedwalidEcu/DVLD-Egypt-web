import { z } from 'zod';
import { LANGUAGES, THEMES } from '../../config/constants.js';
import {
  addressSchema,
  calendarDateStringSchema,
  egyptianPhoneSchema,
  fourPartNameSchema,
  genderSchema,
  nationalIdSchema,
  objectIdSchema,
} from '../../shared/validators/commonSchemas.js';

export const citizenRegisterSchema = z.object({
  nationalId: nationalIdSchema,
  name: fourPartNameSchema,
  dateOfBirth: calendarDateStringSchema,
  gender: genderSchema,
  address: addressSchema,
  phone: egyptianPhoneSchema,
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(8).max(128),
  nationalityCountryId: objectIdSchema.optional(),
});

export const citizenLoginSchema = z.object({
  nationalId: nationalIdSchema,
  password: z.string().min(1).max(128),
});

export const staffLoginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(50),
  password: z.string().min(1).max(128),
});

export const updatePreferencesSchema = z.object({
  language: z.enum([LANGUAGES.AR, LANGUAGES.EN]).optional(),
  theme: z.enum([THEMES.LIGHT, THEMES.DARK, THEMES.SYSTEM]).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20).max(200),
  newPassword: z.string().min(8).max(128),
});
