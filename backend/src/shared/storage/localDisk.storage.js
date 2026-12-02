import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';

const BACKEND_ROOT = path.resolve(import.meta.dirname, '../../../');

function resolveBaseDir() {
  if (process.env.VERCEL && !process.env.UPLOAD_DIR) {
    return '/tmp/dvld-storage';
  }
  const configured = process.env.UPLOAD_DIR || env.UPLOAD_DIR;
  return path.isAbsolute(configured) ? configured : path.resolve(BACKEND_ROOT, configured);
}

function safeResolveKey(storageKey) {
  const baseDir = resolveBaseDir();
  const target = path.resolve(baseDir, storageKey);
  if (!target.startsWith(baseDir + path.sep) && target !== baseDir) {
    throw new Error('Invalid storage key path traversal');
  }
  return target;
}

/**
 * Writes a validated buffer outside the web root under YYYY/MM/<uuid>.<ext>.
 */
export async function putFileBuffer(buffer, extension) {
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const fileName = `${crypto.randomUUID()}.${extension}`;
  const storageKey = path.posix.join(year, month, fileName);

  const absPath = safeResolveKey(storageKey);
  await fsp.mkdir(path.dirname(absPath), { recursive: true });
  await fsp.writeFile(absPath, buffer);

  return storageKey;
}

export function createFileReadStream(storageKey) {
  const absPath = safeResolveKey(storageKey);
  return fs.createReadStream(absPath);
}

export async function fileExists(storageKey) {
  try {
    await fsp.access(safeResolveKey(storageKey));
    return true;
  } catch {
    return false;
  }
}

export async function removeStoredFile(storageKey) {
  try {
    await fsp.unlink(safeResolveKey(storageKey));
  } catch {
    // Ignore if already absent
  }
}
