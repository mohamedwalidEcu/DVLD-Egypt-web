import express from 'express';
import { z } from 'zod';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { validate } from '../../shared/middleware/validate.js';
import { objectIdSchema } from '../../shared/validators/commonSchemas.js';
import { getAuthorizedFileStream } from './files.service.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

router.get(
  '/files/:id',
  authenticate(),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const { fileDoc, stream } = await getAuthorizedFileStream(req.params.id, req.auth);
      res.setHeader('Content-Type', fileDoc.mimeType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="${encodeURIComponent(fileDoc.originalName)}"`
      );
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/public/files/:id',
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const { fileDoc, stream } = await getAuthorizedFileStream(req.params.id, null);
      if (fileDoc.visibility !== 'public') {
        return next(new AppError(404, ERROR_CODES.NOT_FOUND, 'File not found'));
      }
      res.setHeader('Content-Type', fileDoc.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      stream.pipe(res);
    } catch (err) {
      return next(err);
    }
  }
);

export const filesRoutes = router;
