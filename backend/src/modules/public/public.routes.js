import express from 'express';
import { EGYPTIAN_GOVERNORATES } from '../../config/constants.js';
import { pingDatabase } from '../../config/database.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import { paginationQuerySchema } from '../../shared/validators/commonSchemas.js';
import { getPublicNewsArticle, listPublicNews } from '../news/news.service.js';
import { Country } from '../reference/country.model.js';
import {
  listApplicationTypes,
  listLicenseClasses,
  listTestTypes,
} from '../reference/reference.service.js';

const router = express.Router();

export async function handleHealthCheck(_req, res) {
  const dbOk = await pingDatabase().catch(() => false);
  const status = dbOk ? 200 : 503;
  return res.status(status).json({
    success: dbOk,
    data: {
      status: dbOk ? 'ok' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    },
  });
}

router.get('/health', handleHealthCheck);

router.get('/public/governorates', (_req, res) => {
  const items = Object.entries(EGYPTIAN_GOVERNORATES).map(([code, name]) => ({
    code,
    name,
  }));
  return sendSuccess(res, items);
});

router.get('/public/countries', async (_req, res, next) => {
  try {
    const items = await Country.find({ isActive: true })
      .select('_id code name')
      .sort({ code: 1 })
      .lean();
    return sendSuccess(
      res,
      items.map((c) => ({ id: String(c._id), code: c.code, name: c.name }))
    );
  } catch (err) {
    return next(err);
  }
});

router.get('/public/services', async (_req, res, next) => {
  try {
    return sendSuccess(res, await listApplicationTypes());
  } catch (err) {
    return next(err);
  }
});

router.get('/public/license-classes', async (_req, res, next) => {
  try {
    return sendSuccess(res, await listLicenseClasses());
  } catch (err) {
    return next(err);
  }
});

router.get('/public/test-types', async (_req, res, next) => {
  try {
    return sendSuccess(res, await listTestTypes());
  } catch (err) {
    return next(err);
  }
});

router.get(
  '/public/news',
  validate({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const { items, total } = await listPublicNews({ page, limit });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/public/news/:slugOrId', async (req, res, next) => {
  try {
    const article = await getPublicNewsArticle(req.params.slugOrId);
    return sendSuccess(res, article);
  } catch (err) {
    return next(err);
  }
});

export const publicRoutes = router;
