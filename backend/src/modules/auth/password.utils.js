import argon2 from 'argon2';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';

const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  'qwerty123',
  'admin123',
  'admin1234',
  'welcome1',
  'abc12345',
  'egypt123',
  'cairo123',
]);

export async function hashPassword(plainText) {
  // OWASP baseline for Argon2id: 19 MiB memory, 2 iterations, 1 lane
  return argon2.hash(plainText, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash, plainText) {
  if (!hash || !plainText) return false;
  try {
    return await argon2.verify(hash, plainText);
  } catch {
    return false;
  }
}

/**
 * Enforces password complexity rules:
 * - Citizens: >= 8 chars, at least one letter and one digit
 * - Staff: >= 12 chars, at least one letter and one digit
 * - Must not be a common weak password or contain the user's National ID / username
 */
export function assertPasswordPolicy(password, { isStaff = false, nationalId = '', username = '' } = {}) {
  const minLen = isStaff ? 12 : 8;
  const issues = [];

  if (typeof password !== 'string' || password.length < minLen) {
    issues.push({ field: 'password', code: isStaff ? 'PASSWORD_STAFF_MIN_12' : 'PASSWORD_MIN_8' });
  }

  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    issues.push({ field: 'password', code: 'PASSWORD_LETTER_DIGIT_REQUIRED' });
  }

  if (COMMON_PASSWORDS.has(String(password).toLowerCase())) {
    issues.push({ field: 'password', code: 'PASSWORD_TOO_COMMON' });
  }

  if (nationalId && password.includes(nationalId)) {
    issues.push({ field: 'password', code: 'PASSWORD_CONTAINS_IDENTIFIER' });
  }

  if (username && password.toLowerCase().includes(username.toLowerCase())) {
    issues.push({ field: 'password', code: 'PASSWORD_CONTAINS_IDENTIFIER' });
  }

  if (issues.length > 0) {
    throw new AppError(
      422,
      ERROR_CODES.PASSWORD_POLICY_VIOLATION,
      'Password does not meet security requirements',
      issues
    );
  }
}
