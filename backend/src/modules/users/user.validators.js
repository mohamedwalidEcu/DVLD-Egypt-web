import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '../../shared/validators/commonSchemas.js';

export const userIdParamSchema = z.object({
  id: objectIdSchema,
});

export const listUsersQuerySchema = paginationQuerySchema.extend({
  accountType: z.enum(['citizen', 'staff']).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().optional(),
});

export const createStaffUserSchema = z.object({
  personId: objectIdSchema,
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(4)
    .max(30)
    .regex(/^[a-z0-9._]+$/, 'Username may contain lowercase letters, numbers, dots, and underscores'),
  temporaryPassword: z.string().min(12, 'Staff temporary password must be at least 12 characters'),
  roleIds: z.array(objectIdSchema).min(1, 'At least one role must be assigned'),
  isActive: z.boolean().default(true),
});

export const updateStaffUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(4)
    .max(30)
    .regex(/^[a-z0-9._]+$/)
    .optional(),
  roleIds: z.array(objectIdSchema).min(1).optional(),
  isActive: z.boolean().optional(),
});

export const resetUserPasswordSchema = z.object({
  temporaryPassword: z.string().min(12),
});
