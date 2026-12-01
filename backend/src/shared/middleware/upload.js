import { fileTypeFromBuffer } from 'file-type';
import multer from 'multer';
import { FILE_LIMITS } from '../../config/constants.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOCUMENT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

/**
 * Creates a memory-buffered multer middleware + magic-byte sniffer for a given size cap & MIME allow-list.
 */
function createUploadMiddleware({ maxBytes, allowedMimes, fieldName = 'file' }) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
  }).single(fieldName);

  return (req, res, next) => {
    upload(req, res, async (err) => {
      if (err) {
        return next(err);
      }

      if (!req.file) {
        return next(new AppError(400, ERROR_CODES.FILE_REQUIRED, 'No file was uploaded'));
      }

      const detected = await fileTypeFromBuffer(req.file.buffer).catch(() => null);
      if (!detected || !allowedMimes.has(detected.mime)) {
        return next(
          new AppError(
            422,
            ERROR_CODES.UNSUPPORTED_FILE_TYPE,
            'Uploaded file magic bytes do not match an allowed file format'
          )
        );
      }

      // Attach verified MIME and extension instead of trusting client headers
      req.verifiedFile = {
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: detected.mime,
        ext: detected.ext,
      };

      return next();
    });
  };
}

export const uploadPhotoMiddleware = createUploadMiddleware({
  maxBytes: FILE_LIMITS.PHOTO_MAX_BYTES,
  allowedMimes: IMAGE_MIMES,
  fieldName: 'file',
});

export const uploadDocumentMiddleware = createUploadMiddleware({
  maxBytes: FILE_LIMITS.DOCUMENT_MAX_BYTES,
  allowedMimes: DOCUMENT_MIMES,
  fieldName: 'file',
});

export const uploadNewsCoverMiddleware = createUploadMiddleware({
  maxBytes: FILE_LIMITS.NEWS_COVER_MAX_BYTES,
  allowedMimes: IMAGE_MIMES,
  fieldName: 'file',
});
