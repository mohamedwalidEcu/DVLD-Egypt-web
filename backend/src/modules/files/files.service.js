import crypto from 'node:crypto';
import sharp from 'sharp';
import {
  ACCOUNT_TYPES,
  FILE_PURPOSES,
  PERMISSIONS,
} from '../../config/constants.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import {
  createCloudinaryReadStream,
  isCloudinaryConfigured,
  putCloudinaryBuffer,
  removeCloudinaryFile,
} from '../../shared/storage/cloudinary.storage.js';
import {
  createFileReadStream,
  fileExists,
  putFileBuffer,
  removeStoredFile,
} from '../../shared/storage/localDisk.storage.js';
import { FileRecord } from './file.model.js';

/**
 * Re-encodes images with sharp to strip EXIF/GPS metadata and neutralize polyglot payloads.
 * Stores PDFs cleanly as-is after magic-byte verification.
 */
export async function storeUploadedFile(
  verifiedFile,
  { purpose, visibility = 'private', ownerPersonId = null, uploadedBy },
  session = null
) {
  let finalBuffer = verifiedFile.buffer;
  let finalMime = verifiedFile.mimeType;
  let finalExt = verifiedFile.ext;

  if (verifiedFile.mimeType.startsWith('image/')) {
    const maxDim = purpose === FILE_PURPOSES.PERSON_PHOTO ? 800 : 1600;
    const pipeline = sharp(verifiedFile.buffer)
      .rotate()
      .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true });

    if (verifiedFile.mimeType === 'image/png') {
      finalBuffer = await pipeline.png({ quality: 90 }).toBuffer();
      finalMime = 'image/png';
      finalExt = 'png';
    } else if (verifiedFile.mimeType === 'image/webp') {
      finalBuffer = await pipeline.webp({ quality: 88 }).toBuffer();
      finalMime = 'image/webp';
      finalExt = 'webp';
    } else {
      finalBuffer = await pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      finalMime = 'image/jpeg';
      finalExt = 'jpg';
    }
  }

  const sha256 = crypto.createHash('sha256').update(finalBuffer).digest('hex');
  const useCloudinary = isCloudinaryConfigured();
  let storageProvider = 'local';
  let storageKey;
  let externalUrl = null;

  if (useCloudinary) {
    const uploaded = await putCloudinaryBuffer(finalBuffer, finalMime, finalExt);
    storageProvider = 'cloudinary';
    storageKey = uploaded.storageKey;
    externalUrl = uploaded.externalUrl;
  } else {
    storageKey = await putFileBuffer(finalBuffer, finalExt);
  }

  try {
    const [created] = await FileRecord.create(
      [
        {
          storageProvider,
          storageKey,
          externalUrl,
          originalName: verifiedFile.originalName.slice(0, 255),
          mimeType: finalMime,
          sizeBytes: finalBuffer.length,
          sha256,
          visibility,
          purpose,
          ownerPersonId,
          uploadedBy,
          createdBy: uploadedBy,
          updatedBy: uploadedBy,
        },
      ],
      { session }
    );
    return created;
  } catch (err) {
    if (storageProvider === 'cloudinary') {
      await removeCloudinaryFile(storageKey);
    } else {
      await removeStoredFile(storageKey);
    }
    throw err;
  }
}

export async function getAuthorizedFileStream(fileId, auth) {
  const fileDoc = await FileRecord.findById(fileId).lean();
  if (!fileDoc) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'File not found');
  }

  if (fileDoc.visibility !== 'public') {
    if (!auth) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required');
    }

    if (auth.accountType === ACCOUNT_TYPES.CITIZEN) {
      if (String(fileDoc.ownerPersonId) !== String(auth.personId)) {
        // Return 404 to prevent file existence enumeration
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'File not found');
      }
    } else if (auth.accountType === ACCOUNT_TYPES.STAFF) {
      const allowed =
        auth.permissions.has(PERMISSIONS.PEOPLE_VIEW) ||
        auth.permissions.has(PERMISSIONS.APPLICATIONS_VIEW) ||
        auth.permissions.has(PERMISSIONS.DOCUMENTS_REVIEW) ||
        auth.permissions.has(PERMISSIONS.LICENSES_VIEW) ||
        auth.permissions.has(PERMISSIONS.APPOINTMENTS_VIEW) ||
        auth.permissions.has(PERMISSIONS.TESTS_RECORD) ||
        auth.permissions.has(PERMISSIONS.NEWS_MANAGE);
      if (!allowed) {
        throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Insufficient permissions to view this file');
      }
    }
  }

  if (fileDoc.storageProvider === 'cloudinary' && fileDoc.externalUrl) {
    const cloudStream = await createCloudinaryReadStream(fileDoc.externalUrl);
    if (!cloudStream) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Stored binary missing');
    }
    return {
      fileDoc,
      stream: cloudStream,
    };
  }

  const exists = await fileExists(fileDoc.storageKey);
  if (!exists) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Stored binary missing');
  }

  return {
    fileDoc,
    stream: createFileReadStream(fileDoc.storageKey),
  };
}
