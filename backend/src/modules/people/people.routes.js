import express from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { authorize } from '../../shared/middleware/authorize.js';
import { uploadLimiter } from '../../shared/middleware/rateLimiter.js';
import { uploadPhotoMiddleware } from '../../shared/middleware/upload.js';
import { validate } from '../../shared/middleware/validate.js';
import { normalizeSearchName, toAsciiDigits } from '../../shared/utils/arabicNormalize.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import {
  addressSchema,
  calendarDateStringSchema,
  egyptianPhoneSchema,
  fourPartLatinNameSchema,
  fourPartNameSchema,
  genderSchema,
  nationalIdSchema,
  objectIdSchema,
  paginationQuerySchema,
} from '../../shared/validators/commonSchemas.js';
import { extractRequestAuditMeta, recordActivity } from '../audit/audit.service.js';
import {
  archivePerson,
  createPerson,
  formatPersonResponse,
  getPersonDetails,
  lookupPersonByNationalId,
  updatePersonContact,
  updatePersonIdentity,
  updatePersonPhoto,
  verifyPersonIdentity,
} from './people.service.js';
import { Person } from './person.model.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const createPersonSchema = z.object({
  nationalId: nationalIdSchema,
  name: fourPartNameSchema,
  nameEn: fourPartLatinNameSchema.optional(),
  dateOfBirth: calendarDateStringSchema,
  gender: genderSchema,
  address: addressSchema,
  phone: egyptianPhoneSchema,
  email: z.string().trim().toLowerCase().email().optional(),
  nationalityCountryId: objectIdSchema.optional(),
});

const updateContactSchema = z.object({
  address: addressSchema.optional(),
  phone: egyptianPhoneSchema.optional(),
  email: z.string().trim().toLowerCase().email().or(z.literal('')).optional(),
  nameEn: fourPartLatinNameSchema.optional(),
  nationalityCountryId: objectIdSchema.optional(),
});

const updateIdentitySchema = z.object({
  nationalId: nationalIdSchema.optional(),
  name: fourPartNameSchema.optional(),
  dateOfBirth: calendarDateStringSchema.optional(),
  gender: genderSchema.optional(),
  reason: z.string().trim().min(3).max(300),
});

const listPeopleQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().optional(),
  nationalId: z.string().trim().optional(),
});

router.use(authenticate('staff'));

router.get(
  '/lookup',
  authorize(PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.USERS_MANAGE),
  validate({ query: z.object({ nationalId: z.string().trim().min(14).max(20) }) }),
  async (req, res, next) => {
    try {
      const person = await lookupPersonByNationalId(req.query.nationalId, req.auth.permissions);
      return sendSuccess(res, person);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/',
  authorize(PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.USERS_MANAGE),
  validate({ query: listPeopleQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, q, nationalId } = req.query;
      const filter = { isArchived: false };

      if (nationalId) {
        filter.nationalId = toAsciiDigits(nationalId).replace(/\s+/g, '');
      } else if (q) {
        const cleanDigits = toAsciiDigits(q).replace(/\s+/g, '');
        if (/^\d+$/.test(cleanDigits)) {
          filter.$or = [
            { nationalId: { $regex: `^${cleanDigits}` } },
            { personNumber: Number(cleanDigits) },
          ];
        } else {
          filter.searchName = { $regex: normalizeSearchName(q), $options: 'i' };
        }
      }

      const skip = (page - 1) * limit;
      const canViewSensitive = req.auth.permissions.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
      const [items, total] = await Promise.all([
        Person.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate({ path: 'nationalityCountryId', select: '_id code name' })
          .lean(),
        Person.countDocuments(filter),
      ]);

      return sendPaginated(
        res,
        items.map((p) => formatPersonResponse(p, canViewSensitive)),
        { page, limit, total }
      );
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/:id',
  authorize(PERMISSIONS.PEOPLE_VIEW),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const details = await getPersonDetails(req.params.id, req.auth.permissions);
      return sendSuccess(res, details);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/',
  authorize(PERMISSIONS.PEOPLE_CREATE),
  validate({ body: createPersonSchema }),
  async (req, res, next) => {
    try {
      const person = await createPerson(req.body, req.auth.userId);
      await recordActivity({
        actorUserId: req.auth.userId,
        actorAccountType: 'staff',
        action: 'person.created',
        entityType: 'Person',
        entityId: person._id,
        summary: {
          ar: `إضافة سجل شخص رقم ${person.personNumber}`,
          en: `Created person record #${person.personNumber}`,
        },
        meta: extractRequestAuditMeta(req),
      });

      return sendSuccess(res, formatPersonResponse(person, true), 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  authorize(PERMISSIONS.PEOPLE_UPDATE),
  validate({ params: idParam, body: updateContactSchema }),
  async (req, res, next) => {
    try {
      const canViewSensitive = req.auth.permissions.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
      const updated = await updatePersonContact(
        req.params.id,
        req.body,
        req.auth.userId,
        'staff',
        extractRequestAuditMeta(req),
        canViewSensitive
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/identity',
  authorize(PERMISSIONS.PEOPLE_UPDATE_IDENTITY),
  validate({ params: idParam, body: updateIdentitySchema }),
  async (req, res, next) => {
    try {
      const updated = await updatePersonIdentity(
        req.params.id,
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/verify-identity',
  authorize(PERMISSIONS.PEOPLE_UPDATE_IDENTITY),
  validate({
    params: idParam,
    body: z.object({ notes: z.string().trim().max(300).optional() }),
  }),
  async (req, res, next) => {
    try {
      const verification = await verifyPersonIdentity(
        req.params.id,
        req.body,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, verification);
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/:id/photo',
  authorize(PERMISSIONS.PEOPLE_UPDATE),
  uploadLimiter,
  validate({ params: idParam }),
  uploadPhotoMiddleware,
  async (req, res, next) => {
    try {
      const result = await updatePersonPhoto(
        req.params.id,
        req.verifiedFile,
        req.auth.userId,
        'staff',
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id',
  authorize(PERMISSIONS.PEOPLE_ARCHIVE),
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      await archivePerson(req.params.id, req.auth.userId, extractRequestAuditMeta(req));
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  }
);

export const peopleRoutes = router;
