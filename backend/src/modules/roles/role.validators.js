import { z } from 'zod';
import { ALL_PERMISSION_KEYS } from '../../config/constants.js';
import { localizedTextSchema, objectIdSchema } from '../../shared/validators/commonSchemas.js';

const permissionEnum = z.enum(ALL_PERMISSION_KEYS);

export const roleIdParamSchema = z.object({
  id: objectIdSchema,
});

export const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{1,40}$/, 'Role code must use lowercase letters, numbers, and underscores'),
  name: localizedTextSchema,
  description: z
    .object({
      ar: z.string().trim().default(''),
      en: z.string().trim().default(''),
    })
    .default({ ar: '', en: '' }),
  permissions: z.array(permissionEnum).default([]),
});

export const updateRoleSchema = z.object({
  name: localizedTextSchema.optional(),
  description: z
    .object({
      ar: z.string().trim(),
      en: z.string().trim(),
    })
    .optional(),
  permissions: z.array(permissionEnum).optional(),
});
