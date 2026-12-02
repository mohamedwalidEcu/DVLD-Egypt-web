import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env file when running outside test runners or when not already injected
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters for security'),
  JWT_ACCESS_EXPIRES_CITIZEN: z.string().default('15m'),
  JWT_ACCESS_EXPIRES_STAFF: z.string().default('10m'),
  REFRESH_TOKEN_DAYS_CITIZEN: z.coerce.number().int().min(1).default(7),
  REFRESH_TOKEN_HOURS_STAFF: z.coerce.number().int().min(1).default(12),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  UPLOAD_DIR: z.string().default('./storage'),
  COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).optional(),
  SEED_DEMO_ACCOUNTS: z.enum(['true', 'false']).optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_FOLDER: z.string().default('dvld-egypt'),
  SEED_ADMIN_NATIONAL_ID: z.string().optional(),
  SEED_ADMIN_USERNAME: z.string().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  SEED_ADMIN_PHONE: z.string().optional(),
  SEED_ADMIN_EMAIL: z.string().optional(),
});

/**
 * Validates environment variables on startup so misconfigurations fail fast.
 */
export function loadEnv(overrides = {}) {
  const parsed = envSchema.safeParse({ ...process.env, ...overrides });

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }

  return Object.freeze({
    ...parsed.data,
    isCloudinaryEnabled: Boolean(
      parsed.data.CLOUDINARY_CLOUD_NAME &&
        parsed.data.CLOUDINARY_API_KEY &&
        parsed.data.CLOUDINARY_API_SECRET
    ),
    corsOriginsList: parsed.data.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  });
}

export const env = loadEnv();
