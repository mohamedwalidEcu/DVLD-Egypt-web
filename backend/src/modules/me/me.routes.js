import express from 'express';
import { z } from 'zod';
import {
  ACCOUNT_TYPES,
  APPLICATION_CHANNELS,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  APPOINTMENT_STATUS,
  DOCUMENT_TYPES,
  PAYMENT_PURPOSES,
  PAYMENT_STATUS,
  TEST_TYPE_CODES,
} from '../../config/constants.js';
import { authenticate } from '../../shared/middleware/authenticate.js';
import { requireIdempotency } from '../../shared/middleware/idempotency.js';
import { uploadLimiter } from '../../shared/middleware/rateLimiter.js';
import { uploadDocumentMiddleware, uploadPhotoMiddleware } from '../../shared/middleware/upload.js';
import { validate } from '../../shared/middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../shared/utils/response.js';
import {
  addressSchema,
  egyptianPhoneSchema,
  fourPartLatinNameSchema,
  objectIdSchema,
  paginationQuerySchema,
} from '../../shared/validators/commonSchemas.js';
import { Application } from '../applications/application.model.js';
import {
  cancelApplication,
  getApplicationDetails,
  listApplications,
  submitApplication,
} from '../applications/applications.service.js';
import { checkApplicationEligibility } from '../applications/eligibilityEngine.js';
import { extractRequestAuditMeta } from '../audit/audit.service.js';
import {
  deleteCitizenPendingDocument,
  listPersonDocuments,
  uploadPersonDocument,
} from '../documents/documents.service.js';
import { Payment } from '../payments/payment.model.js';
import {
  getPaymentDetails,
  initiateCitizenOnlinePayment,
  listPayments,
  simulateCitizenPayment,
} from '../payments/payments.service.js';
import {
  getPersonDetails,
  updatePersonContact,
  updatePersonPhoto,
} from '../people/people.service.js';
import { Person } from '../people/person.model.js';
import { User } from '../users/user.model.js';
import { License } from '../licensing/license.model.js';
import { DetainedLicense } from '../licensing/detainedLicense.model.js';
import { getLicenseDetails, listLicenses } from '../licensing/licenses.service.js';
import { listDetentions } from '../licensing/detentions.service.js';
import { listInternationalLicenses } from '../licensing/internationalLicenses.service.js';
import {
  getUnreadNotificationCount,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../notifications/notifications.service.js';
import {
  bookAppointment,
  bookRetakeAndCreateApplication,
  cancelAppointment,
  listAppointments,
  rescheduleAppointment,
} from '../testing/appointments.service.js';
import { listAvailableCitizenSlots } from '../testing/slots.service.js';
import { TestAppointment } from '../testing/testAppointment.model.js';

const router = express.Router();
const idParam = z.object({ id: objectIdSchema });

const updateMyProfileSchema = z.object({
  phone: egyptianPhoneSchema.optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  address: addressSchema.optional(),
  nameEn: fourPartLatinNameSchema.optional(),
});

const eligibilitySchema = z.object({
  type: z.enum(Object.values(APPLICATION_TYPE_CODES)),
  licenseClassId: objectIdSchema.optional(),
  sourceLicenseId: objectIdSchema.optional(),
  detentionId: objectIdSchema.optional(),
});

const submitMyAppSchema = z.object({
  type: z.enum(Object.values(APPLICATION_TYPE_CODES)),
  licenseClassId: objectIdSchema.optional(),
  sourceLicenseId: objectIdSchema.optional(),
  detentionId: objectIdSchema.optional(),
  documentIds: z.array(objectIdSchema).default([]),
});

const listMyAppsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(Object.values(APPLICATION_STATUS)).optional(),
  type: z.enum(Object.values(APPLICATION_TYPE_CODES)).optional(),
});

const initiatePaymentSchema = z.object({
  applicationId: objectIdSchema,
  appointmentId: objectIdSchema.optional(),
  purpose: z.enum(Object.values(PAYMENT_PURPOSES)).default(PAYMENT_PURPOSES.APPLICATION_FEE),
});

const citizenBookAppointmentSchema = z.object({
  applicationId: objectIdSchema,
  testTypeId: objectIdSchema,
  slotId: objectIdSchema,
});

const citizenRetakeSchema = z.object({
  failedTestId: objectIdSchema,
  slotId: objectIdSchema,
});

const citizenRescheduleSchema = z.object({
  slotId: objectIdSchema,
});

router.use(authenticate(ACCOUNT_TYPES.CITIZEN));

// Overview
router.get('/overview', async (req, res, next) => {
  try {
    const [
      userDoc,
      activeApplicationsCount,
      pendingPaymentsCount,
      completedApplicationsCount,
      activeLicensesCount,
      upcomingAppointmentsCount,
      activeDetentionsCount,
      unreadNotifications,
    ] = await Promise.all([
      User.findById(req.auth.userId).select('identityVerification').lean(),
      Application.countDocuments({
        applicantPersonId: req.auth.personId,
        status: {
          $in: [
            APPLICATION_STATUS.PENDING_PAYMENT,
            APPLICATION_STATUS.SUBMITTED,
            APPLICATION_STATUS.IN_PROGRESS,
            APPLICATION_STATUS.READY_FOR_ISSUANCE,
          ],
        },
      }),
      Payment.countDocuments({
        payerPersonId: req.auth.personId,
        status: PAYMENT_STATUS.PENDING,
        expiresAt: { $gt: new Date() },
      }),
      Application.countDocuments({
        applicantPersonId: req.auth.personId,
        status: APPLICATION_STATUS.COMPLETED,
      }),
      License.countDocuments({
        personId: req.auth.personId,
        isActive: true,
        isDetained: false,
        expirationDate: { $gte: new Date() },
      }),
      TestAppointment.countDocuments({
        personId: req.auth.personId,
        status: APPOINTMENT_STATUS.SCHEDULED,
        appointmentDate: { $gte: new Date() },
      }),
      DetainedLicense.countDocuments({
        personId: req.auth.personId,
        isReleased: false,
      }),
      getUnreadNotificationCount(req.auth.userId),
    ]);

    return sendSuccess(res, {
      identityVerification: userDoc?.identityVerification || { status: 'unverified' },
      activeApplicationsCount,
      pendingPaymentsCount,
      completedApplicationsCount,
      activeLicensesCount,
      upcomingAppointmentsCount,
      activeDetentionsCount,
      unreadNotificationsCount: unreadNotifications.unreadCount,
    });
  } catch (err) {
    return next(err);
  }
});

// Profile & Documents
router.get('/profile', async (req, res, next) => {
  try {
    const profile = await getPersonDetails(req.auth.personId, new Set(), true);
    return sendSuccess(res, profile);
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/profile',
  validate({ body: updateMyProfileSchema }),
  async (req, res, next) => {
    try {
      const updated = await updatePersonContact(
        req.auth.personId,
        req.body,
        req.auth.userId,
        ACCOUNT_TYPES.CITIZEN,
        extractRequestAuditMeta(req),
        true
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/profile/photo',
  uploadLimiter,
  uploadPhotoMiddleware,
  async (req, res, next) => {
    try {
      const result = await updatePersonPhoto(
        req.auth.personId,
        req.verifiedFile,
        req.auth.userId,
        ACCOUNT_TYPES.CITIZEN,
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/documents', async (req, res, next) => {
  try {
    const docs = await listPersonDocuments(req.auth.personId);
    return sendSuccess(res, docs);
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/documents',
  uploadLimiter,
  uploadDocumentMiddleware,
  validate({
    body: z.object({
      type: z.enum(Object.values(DOCUMENT_TYPES)),
      applicationId: objectIdSchema.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const created = await uploadPersonDocument(
        {
          personId: req.auth.personId,
          applicationId: req.body.applicationId || null,
          type: req.body.type,
          verifiedFile: req.verifiedFile,
          actorUserId: req.auth.userId,
          actorAccountType: ACCOUNT_TYPES.CITIZEN,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/documents/:id',
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      await deleteCitizenPendingDocument(
        req.params.id,
        req.auth.personId,
        req.auth.userId,
        extractRequestAuditMeta(req)
      );
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  }
);

// Eligibility & Applications
router.post(
  '/eligibility',
  validate({ body: eligibilitySchema }),
  async (req, res, next) => {
    try {
      const person = await Person.findById(req.auth.personId).lean();
      const result = await checkApplicationEligibility({
        person,
        type: req.body.type,
        licenseClassId: req.body.licenseClassId,
        sourceLicenseId: req.body.sourceLicenseId,
        detentionId: req.body.detentionId,
        channel: APPLICATION_CHANNELS.PORTAL,
      });
      return sendSuccess(res, {
        eligible: result.eligible,
        reasons: result.reasons,
        estimatedFees: result.estimatedFees,
        willSupersedeActiveInternational: result.willSupersedeActiveInternational,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/applications',
  validate({ query: listMyAppsQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, status, type } = req.query;
      const { items, total } = await listApplications({
        query: { status, type },
        page,
        limit,
        applicantPersonId: req.auth.personId,
        forceSensitive: true,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/applications',
  requireIdempotency({ required: true }),
  validate({ body: submitMyAppSchema }),
  async (req, res, next) => {
    try {
      const result = await submitApplication(
        {
          applicantPersonId: req.auth.personId,
          type: req.body.type,
          licenseClassId: req.body.licenseClassId,
          sourceLicenseId: req.body.sourceLicenseId,
          detentionId: req.body.detentionId,
          documentIds: req.body.documentIds,
          channel: APPLICATION_CHANNELS.PORTAL,
          actorUserId: req.auth.userId,
          actorAccountType: ACCOUNT_TYPES.CITIZEN,
          idempotencyKey: req.headers['idempotency-key'],
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/applications/:id',
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const details = await getApplicationDetails(req.params.id, {
        citizenPersonId: req.auth.personId,
      });
      return sendSuccess(res, details);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/applications/:id/cancel',
  validate({
    params: idParam,
    body: z.object({ reason: z.string().trim().max(500).optional() }).default({}),
  }),
  async (req, res, next) => {
    try {
      const updated = await cancelApplication(
        req.params.id,
        { reason: req.body.reason },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.CITIZEN,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

// Citizen Payments
router.get(
  '/payments',
  validate({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const { items, total } = await listPayments({
        filter: { payerPersonId: req.auth.personId },
        page,
        limit,
        forceSensitive: true,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/payments/:id',
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const payment = await getPaymentDetails(req.params.id, {
        personId: req.auth.personId,
        forceSensitive: true,
      });
      return sendSuccess(res, payment);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/payments',
  requireIdempotency({ required: true }),
  validate({ body: initiatePaymentSchema }),
  async (req, res, next) => {
    try {
      const payment = await initiateCitizenOnlinePayment(
        {
          applicationId: req.body.applicationId,
          appointmentId: req.body.appointmentId,
          purpose: req.body.purpose,
          personId: req.auth.personId,
          userId: req.auth.userId,
          idempotencyKey: req.headers['idempotency-key'],
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, payment, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/payments/:id/simulate',
  validate({
    params: idParam,
    body: z.object({ outcome: z.enum(['paid', 'failed']).default('paid') }).default({}),
  }),
  async (req, res, next) => {
    try {
      const result = await simulateCitizenPayment(
        req.params.id,
        {
          personId: req.auth.personId,
          userId: req.auth.userId,
          outcome: req.body.outcome,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

// Citizen Available Slots & Test Appointments
router.get(
  '/available-slots',
  validate({
    query: z.object({
      testTypeId: objectIdSchema.optional(),
      testTypeCode: z.enum(Object.values(TEST_TYPE_CODES)).optional(),
      excludeSlotId: objectIdSchema.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await listAvailableCitizenSlots({
        testTypeId: req.query.testTypeId,
        testTypeCode: req.query.testTypeCode,
        excludeSlotId: req.query.excludeSlotId,
      });
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/test-appointments',
  validate({
    query: paginationQuerySchema.extend({
      status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, status } = req.query;
      const filter = { personId: req.auth.personId };
      if (status) filter.status = status;

      const { items, total } = await listAppointments({
        filter,
        page,
        limit,
        forceSensitive: true,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/test-appointments',
  requireIdempotency({ required: true }),
  validate({ body: citizenBookAppointmentSchema }),
  async (req, res, next) => {
    try {
      const result = await bookAppointment(
        {
          ...req.body,
          idempotencyKey: req.headers['idempotency-key'],
        },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.CITIZEN,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/test-appointments/retake',
  requireIdempotency({ required: true }),
  validate({ body: citizenRetakeSchema }),
  async (req, res, next) => {
    try {
      const result = await bookRetakeAndCreateApplication(
        {
          failedTestId: req.body.failedTestId,
          slotId: req.body.slotId,
          idempotencyKey: req.headers['idempotency-key'],
        },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.CITIZEN,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, result, 201);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/test-appointments/:id/reschedule',
  validate({ params: idParam, body: citizenRescheduleSchema }),
  async (req, res, next) => {
    try {
      const updated = await rescheduleAppointment(
        req.params.id,
        { slotId: req.body.slotId },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.CITIZEN,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/test-appointments/:id/cancel',
  validate({
    params: idParam,
    body: z.object({ reason: z.string().trim().max(300).optional() }).default({}),
  }),
  async (req, res, next) => {
    try {
      const updated = await cancelAppointment(
        req.params.id,
        { reason: req.body.reason },
        {
          userId: req.auth.userId,
          personId: req.auth.personId,
          accountType: ACCOUNT_TYPES.CITIZEN,
        },
        extractRequestAuditMeta(req)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

// Citizen Licenses
router.get(
  '/licenses',
  validate({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const { items, total } = await listLicenses({
        query: { personId: req.auth.personId },
        page,
        limit,
        forceSensitive: true,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/licenses/:id',
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const item = await getLicenseDetails(req.params.id, {
        personId: req.auth.personId,
        forceSensitive: true,
      });
      return sendSuccess(res, item);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/detentions',
  validate({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const { items, total } = await listDetentions({
        personId: req.auth.personId,
        page,
        limit,
        forceSensitive: true,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/international-licenses',
  validate({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const { items, total } = await listInternationalLicenses({
        personId: req.auth.personId,
        page,
        limit,
        forceSensitive: true,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

// Notifications
const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

router.get(
  '/notifications',
  validate({ query: listNotificationsQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, unreadOnly } = req.query;
      const { items, total } = await listUserNotifications(req.auth.userId, {
        page,
        limit,
        unreadOnly,
      });
      return sendPaginated(res, items, { page, limit, total });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/notifications/unread-count', async (req, res, next) => {
  try {
    const result = await getUnreadNotificationCount(req.auth.userId);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/notifications/:id/read',
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const item = await markNotificationRead(req.auth.userId, req.params.id);
      return sendSuccess(res, item);
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/notifications/read-all', async (req, res, next) => {
  try {
    const result = await markAllNotificationsRead(req.auth.userId);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});

export const meRoutes = router;
