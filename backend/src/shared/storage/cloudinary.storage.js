import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { env } from '../../config/env.js';

function signCloudinaryParams(params, apiSecret) {
  const toSign = Object.entries(params)
    .filter(([, val]) => val !== undefined && val !== null && val !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => `${key}=${val}`)
    .join('&');

  return crypto.createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

function getCloudinaryCredentials() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME || env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY || env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET || env.CLOUDINARY_API_SECRET;
  const folder = process.env.CLOUDINARY_FOLDER || env.CLOUDINARY_FOLDER || 'dvld-egypt';
  return { cloudName, apiKey, apiSecret, folder };
}

export function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
}

/**
 * Uploads a validated buffer to Cloudinary via signed REST upload (zero external SDK required).
 */
export async function putCloudinaryBuffer(buffer, mimeType, extension) {
  const { cloudName, apiKey, apiSecret, folder } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary credentials are not configured');
  }

  const resourceType = mimeType === 'application/pdf' ? 'raw' : 'image';
  const timestamp = Math.floor(Date.now() / 1000);
  const idBase = crypto.randomUUID();
  const publicId = resourceType === 'raw' ? `${idBase}.${extension}` : idBase;

  const signature = signCloudinaryParams(
    { folder, public_id: publicId, timestamp },
    apiSecret
  );

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), `${idBase}.${extension}`);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`;
  const response = await fetch(endpoint, { method: 'POST', body: form });
  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.secure_url) {
    throw new Error(payload?.error?.message || `Cloudinary upload failed (${response.status})`);
  }

  return {
    storageKey: `cloudinary:${resourceType}:${payload.public_id}`,
    externalUrl: payload.secure_url,
  };
}

/**
 * Streams a file from its stored Cloudinary HTTPS URL so Express RBAC checks remain enforced.
 */
export async function createCloudinaryReadStream(externalUrl) {
  const response = await fetch(externalUrl);
  if (!response.ok || !response.body) {
    return null;
  }
  return Readable.fromWeb(response.body);
}

/**
 * Deletes an uploaded Cloudinary asset (used on DB transaction rollback).
 */
export async function removeCloudinaryFile(storageKey) {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret || !storageKey?.startsWith('cloudinary:')) {
    return;
  }

  const [, resourceType, ...idParts] = storageKey.split(':');
  const publicId = idParts.join(':');
  if (!resourceType || !publicId) return;

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: publicId, timestamp }, apiSecret);

  const form = new FormData();
  form.append('public_id', publicId);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);

  try {
    await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/destroy`,
      { method: 'POST', body: form }
    );
  } catch {
    // Best-effort rollback cleanup
  }
}
