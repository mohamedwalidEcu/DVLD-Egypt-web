import crypto from 'node:crypto';
import {
  ACCOUNT_TYPES,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  APPOINTMENT_STATUS,
  PAYMENT_METHODS,
  PAYMENT_PROVIDERS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUS,
  PERMISSIONS,
} from '../../config/constants.js';
import { getNextSequence } from '../../shared/database/counters.model.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { Application } from '../applications/application.model.js';
import { applyStatusTransition } from '../applications/statusMachine.js';
import { recordActivity } from '../audit/audit.service.js';
import { notifyPersonCitizen } from '../notifications/notifications.service.js';
import { maskNationalId } from '../people/people.service.js';
import { ApplicationType } from '../reference/applicationType.model.js';
import { LicenseClass } from '../reference/licenseClass.model.js';
import { Setting } from '../reference/setting.model.js';
import { TestType } from '../reference/testType.model.js';
import { DetainedLicense } from '../licensing/detainedLicense.model.js';
import { TestAppointment } from '../testing/testAppointment.model.js';
import { getEffectiveTestFeePiasters } from '../testing/testing.helpers.js';
import { Payment } from './payment.model.js';
import { counterCashProvider } from './providers/counterCash.provider.js';
import { getOnlinePaymentProvider } from './providers/paymentProvider.registry.js';

export function formatPaymentResponse(payment, includeSensitivePayer = false) {
  if (!payment) return null;
  const app =
    payment.applicationId && typeof payment.applicationId === 'object'
      ? payment.applicationId
      : null;
  const payer =
    payment.payerPersonId && typeof payment.payerPersonId === 'object'
      ? payment.payerPersonId
      : null;

  return {
    id: String(payment._id),
    paymentNumber: payment.paymentNumber,
    applicationId: app ? String(app._id) : String(payment.applicationId),
    application: app
      ? {
          id: String(app._id),
          applicationNumber: app.applicationNumber,
          type: app.type,
          status: app.status,
        }
      : null,
    payerPersonId: payer ? String(payer._id) : String(payment.payerPersonId),
    payer: payer
      ? {
          id: String(payer._id),
          personNumber: payer.personNumber,
          nationalId: includeSensitivePayer
            ? payer.nationalId
            : maskNationalId(payer.nationalId),
          fullName: [payer.name?.first, payer.name?.second, payer.name?.third, payer.name?.last]
            .filter(Boolean)
            .join(' '),
        }
      : null,
    items: (payment.items || []).map((item) => ({
      purpose: item.purpose,
      target: { kind: item.target.kind, id: String(item.target.id) },
      amountPiasters: item.amountPiasters,
      description: item.description,
    })),
    amountPiasters: payment.amountPiasters,
    currency: payment.currency,
    method: payment.method,
    provider: payment.provider,
    providerReference: payment.providerReference || null,
    status: payment.status,
    paidAt: payment.paidAt || null,
    expiresAt: payment.expiresAt || null,
    checkoutUrl:
      payment.status === PAYMENT_STATUS.PENDING && payment.method === PAYMENT_METHODS.ONLINE
        ? `/portal/payments/${payment._id}/checkout`
        : null,
    refund: payment.refund?.at ? payment.refund : null,
    createdAt: payment.createdAt,
  };
}

export async function createPendingOnlinePaymentInSession(
  { applicationId, payerPersonId, items, actorUserId, idempotencyKey, expiresInMinutes = 1440 },
  session
) {
  const paymentNumber = await getNextSequence('payment', session, 900001);
  const amountPiasters = items.reduce((sum, item) => sum + item.amountPiasters, 0);
  const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);

  const [created] = await Payment.create(
    [
      {
        paymentNumber,
        payerPersonId,
        applicationId,
        items,
        amountPiasters,
        currency: 'EGP',
        method: PAYMENT_METHODS.ONLINE,
        provider: PAYMENT_PROVIDERS.SIMULATED,
        status: PAYMENT_STATUS.PENDING,
        idempotencyKey: idempotencyKey || `pay-${crypto.randomUUID()}`,
        expiresAt,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      },
    ],
    { session }
  );

  return created;
}

export async function createPaidCashPaymentInSession(
  { applicationId, payerPersonId, items, staffUserId, idempotencyKey },
  session
) {
  const paymentNumber = await getNextSequence('payment', session, 900001);
  const amountPiasters = items.reduce((sum, item) => sum + item.amountPiasters, 0);
  const providerReference = counterCashProvider.createCashReference(paymentNumber);

  const [created] = await Payment.create(
    [
      {
        paymentNumber,
        payerPersonId,
        applicationId,
        items,
        amountPiasters,
        currency: 'EGP',
        method: PAYMENT_METHODS.CASH,
        provider: PAYMENT_PROVIDERS.COUNTER,
        providerReference,
        status: PAYMENT_STATUS.PAID,
        idempotencyKey: idempotencyKey || `cash-${crypto.randomUUID()}`,
        paidAt: new Date(),
        receivedBy: staffUserId,
        createdBy: staffUserId,
        updatedBy: staffUserId,
      },
    ],
    { session }
  );

  return created;
}

async function computeApplicationFeeItem(application, session) {
  if (application.status !== APPLICATION_STATUS.PENDING_PAYMENT) {
    throw new AppError(
      422,
      ERROR_CODES.NOTHING_PAYABLE,
      'Application is not awaiting application fee payment'
    );
  }

  if (application.fees.paidApplicationFeePiasters >= application.fees.applicationFeePiasters) {
    throw new AppError(409, ERROR_CODES.ALREADY_PAID, 'Application fee has already been paid');
  }

  const appType = await ApplicationType.findById(application.applicationTypeId)
    .session(session)
    .lean();

  const amountDue =
    application.fees.applicationFeePiasters - application.fees.paidApplicationFeePiasters;

  return {
    purpose: PAYMENT_PURPOSES.APPLICATION_FEE,
    target: { kind: 'application', id: application._id },
    amountPiasters: amountDue,
    description: appType?.title || {
      ar: 'رسوم تقديم الطلب',
      en: 'Application submission fee',
    },
  };
}

async function computeSubmissionFeeItems(application, session) {
  const appFeeItem = await computeApplicationFeeItem(application, session);
  const items = [appFeeItem];

  if (
    application.type === APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE &&
    application.detentionId
  ) {
    const finePaid = await Payment.exists({
      applicationId: application._id,
      status: PAYMENT_STATUS.PAID,
      'items.purpose': PAYMENT_PURPOSES.DETENTION_FINE,
    }).session(session);
    if (!finePaid) {
      const detention = await DetainedLicense.findById(application.detentionId)
        .session(session)
        .lean();
      if (detention && !detention.isReleased) {
        items.push({
          purpose: PAYMENT_PURPOSES.DETENTION_FINE,
          target: { kind: 'detention', id: detention._id },
          amountPiasters: detention.fineFeesPiasters,
          description: {
            ar: 'غرامة فك حجز رخصة القيادة',
            en: 'Detained license release fine',
          },
        });
      }
    }
  }

  return items;
}

async function computeLicenseFeeItem(application, session) {
  if (application.status !== APPLICATION_STATUS.READY_FOR_ISSUANCE || !application.licenseClassId) {
    throw new AppError(
      422,
      ERROR_CODES.NOTHING_PAYABLE,
      'Application is not ready for license issuance fee payment'
    );
  }

  const alreadyPaid = await Payment.exists({
    applicationId: application._id,
    status: PAYMENT_STATUS.PAID,
    'items.purpose': PAYMENT_PURPOSES.LICENSE_FEE,
  }).session(session);
  if (alreadyPaid) {
    throw new AppError(409, ERROR_CODES.ALREADY_PAID, 'License issuance fee has already been paid');
  }

  const licenseClass = await LicenseClass.findById(application.licenseClassId)
    .session(session)
    .lean();
  if (!licenseClass) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'License class not found');
  }

  return {
    purpose: PAYMENT_PURPOSES.LICENSE_FEE,
    target: { kind: 'application', id: application._id },
    amountPiasters: licenseClass.feePiasters,
    description: licenseClass.name,
  };
}

async function computeTestFeeItems({ application, appointmentId = null }, session) {
  const query = appointmentId
    ? { _id: appointmentId, applicationId: application._id }
    : { applicationId: application._id, status: APPOINTMENT_STATUS.PENDING_PAYMENT };
  const appt = await TestAppointment.findOne(query).session(session);
  if (!appt) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Pending test appointment not found');
  }
  if (appt.status === APPOINTMENT_STATUS.SCHEDULED || appt.status === APPOINTMENT_STATUS.COMPLETED) {
    throw new AppError(409, ERROR_CODES.ALREADY_PAID, 'Test appointment fee has already been paid');
  }
  if (appt.status !== APPOINTMENT_STATUS.PENDING_PAYMENT) {
    throw new AppError(422, ERROR_CODES.NOTHING_PAYABLE, 'Test appointment is not awaiting payment');
  }

  const testType = await TestType.findById(appt.testTypeId).session(session).lean();
  if (!testType) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test type not found');
  }

  const items = [];
  if (appt.retakeApplicationId) {
    const retakeApp = await Application.findById(appt.retakeApplicationId).session(session);
    if (retakeApp && retakeApp.status === APPLICATION_STATUS.PENDING_PAYMENT) {
      items.push(await computeApplicationFeeItem(retakeApp, session));
    }
  }
  items.push({
    purpose: PAYMENT_PURPOSES.TEST_FEE,
    target: { kind: 'testAppointment', id: appt._id },
    amountPiasters: getEffectiveTestFeePiasters(testType, application.licenseClassId),
    description: testType.title,
  });

  return { appointment: appt, items };
}

async function settlePaymentTargetsInTransaction(payment, actorUserId, session) {
  for (const item of payment.items) {
    if (
      item.purpose === PAYMENT_PURPOSES.APPLICATION_FEE &&
      item.target.kind === 'application'
    ) {
      const app = await Application.findById(item.target.id).session(session);
      if (app && app.status === APPLICATION_STATUS.PENDING_PAYMENT) {
        app.fees.paidApplicationFeePiasters += item.amountPiasters;
        const targetStatus =
          app.type === APPLICATION_TYPE_CODES.RETAKE_TEST
            ? APPLICATION_STATUS.IN_PROGRESS
            : APPLICATION_STATUS.SUBMITTED;
        applyStatusTransition(app, targetStatus, actorUserId);
        app.updatedBy = actorUserId;
        await app.save({ session });

        await notifyPersonCitizen(
          {
            personId: app.applicantPersonId,
            templateKey: 'application.status_changed',
            params: {
              applicationNumber: app.applicationNumber,
              status: app.status,
              serviceCode: app.type,
            },
            link: `/portal/applications/${app._id}`,
          },
          session
        );
      }
    } else if (
      item.purpose === PAYMENT_PURPOSES.TEST_FEE &&
      item.target.kind === 'testAppointment'
    ) {
      const appt = await TestAppointment.findById(item.target.id).session(session);
      if (appt && appt.status === APPOINTMENT_STATUS.PENDING_PAYMENT) {
        appt.status = APPOINTMENT_STATUS.SCHEDULED;
        appt.holdExpiresAt = null;
        appt.paidFeesPiasters = item.amountPiasters;
        appt.updatedBy = actorUserId;
        await appt.save({ session });
      }
    }
  }
}

export async function initiateCitizenOnlinePayment(
  {
    applicationId,
    appointmentId = null,
    purpose = PAYMENT_PURPOSES.APPLICATION_FEE,
    personId,
    userId,
    idempotencyKey,
  },
  auditMeta
) {
  const onlineSetting = await Setting.findOne({ key: 'payments.onlineEnabled' }).lean();
  if (onlineSetting && onlineSetting.value === false) {
    throw new AppError(
      422,
      ERROR_CODES.PAYMENT_PROVIDER_UNAVAILABLE,
      'Online payments are currently disabled'
    );
  }

  const provider = getOnlinePaymentProvider(PAYMENT_PROVIDERS.SIMULATED);
  provider.assertAvailable();

  return withTransaction(async (session) => {
    const application = await Application.findOne({
      _id: applicationId,
      applicantPersonId: personId,
    }).session(session);

    if (!application) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
    }

    let items = [];
    let paymentApplicationId = application._id;

    if (purpose === PAYMENT_PURPOSES.APPLICATION_FEE) {
      items = await computeSubmissionFeeItems(application, session);
    } else if (purpose === PAYMENT_PURPOSES.LICENSE_FEE) {
      items = [await computeLicenseFeeItem(application, session)];
    } else if (purpose === PAYMENT_PURPOSES.TEST_FEE) {
      const resolved = await computeTestFeeItems({ application, appointmentId }, session);
      items = resolved.items;
      if (resolved.appointment.retakeApplicationId) {
        paymentApplicationId = resolved.appointment.retakeApplicationId;
      }
    } else {
      throw new AppError(
        422,
        ERROR_CODES.NOTHING_PAYABLE,
        'Unsupported payment purpose for this phase'
      );
    }

    // Reuse active pending payment if one already exists and has not expired
    const existingPending = await Payment.findOne({
      applicationId: paymentApplicationId,
      status: PAYMENT_STATUS.PENDING,
      'items.purpose': purpose,
      expiresAt: { $gt: new Date() },
    }).session(session);

    if (existingPending) {
      return formatPaymentResponse(existingPending);
    }

    const created = await createPendingOnlinePaymentInSession(
      {
        applicationId: paymentApplicationId,
        payerPersonId: personId,
        items,
        actorUserId: userId,
        idempotencyKey,
      },
      session
    );

    await recordActivity(
      {
        actorUserId: userId,
        actorAccountType: ACCOUNT_TYPES.CITIZEN,
        action: 'payment.initiated',
        entityType: 'Payment',
        entityId: created._id,
        summary: {
          ar: `بدء سداد إلكتروني رقم #${created.paymentNumber}`,
          en: `Initiated online payment #${created.paymentNumber}`,
        },
        meta: auditMeta,
      },
      session
    );

    return formatPaymentResponse(created);
  });
}

/**
 * T2: Atomically marks a pending payment as PAID and advances linked application targets.
 */
async function confirmPaymentInTransaction(payment, { providerReference, actorUserId, actorType }, auditMeta, session) {
  if (payment.status === PAYMENT_STATUS.PAID) {
    throw new AppError(409, ERROR_CODES.ALREADY_PAID, 'Payment is already settled');
  }

  if (payment.status !== PAYMENT_STATUS.PENDING) {
    throw new AppError(
      422,
      ERROR_CODES.INVALID_PAYMENT_STATE,
      `Payment cannot be confirmed from state ${payment.status}`
    );
  }

  if (payment.expiresAt && payment.expiresAt.getTime() <= Date.now()) {
    payment.status = PAYMENT_STATUS.EXPIRED;
    await payment.save({ session });
    throw new AppError(422, ERROR_CODES.PAYMENT_EXPIRED, 'Payment session expired');
  }

  payment.status = PAYMENT_STATUS.PAID;
  payment.paidAt = new Date();
  payment.providerReference = providerReference;
  payment.updatedBy = actorUserId;
  await payment.save({ session });

  await settlePaymentTargetsInTransaction(payment, actorUserId, session);

  await recordActivity(
    {
      actorUserId,
      actorAccountType: actorType,
      action: 'payment.paid',
      entityType: 'Payment',
      entityId: payment._id,
      summary: {
        ar: `تأكيد سداد إيصال رقم #${payment.paymentNumber}`,
        en: `Confirmed EGP payment #${payment.paymentNumber}`,
      },
      changes: {
        after: {
          amountPiasters: payment.amountPiasters,
          providerReference: payment.providerReference,
        },
      },
      meta: auditMeta,
    },
    session
  );

  await notifyPersonCitizen(
    {
      personId: payment.payerPersonId,
      templateKey: 'payment.paid',
      params: {
        paymentNumber: payment.paymentNumber,
        amountPiasters: payment.amountPiasters,
      },
      link: `/portal/payments/${payment._id}/checkout`,
    },
    session
  );

  return payment;
}

export async function simulateCitizenPayment(
  paymentId,
  { personId, userId, outcome = 'paid' },
  auditMeta
) {
  const provider = getOnlinePaymentProvider(PAYMENT_PROVIDERS.SIMULATED);
  provider.assertAvailable();

  return withTransaction(async (session) => {
    const payment = await Payment.findOne({
      _id: paymentId,
      payerPersonId: personId,
    }).session(session);

    if (!payment) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Payment not found');
    }

    if (outcome === 'failed') {
      if (payment.status !== PAYMENT_STATUS.PENDING) {
        throw new AppError(422, ERROR_CODES.INVALID_PAYMENT_STATE, 'Payment is not pending');
      }
      payment.status = PAYMENT_STATUS.FAILED;
      payment.updatedBy = userId;
      await payment.save({ session });

      await recordActivity(
        {
          actorUserId: userId,
          actorAccountType: ACCOUNT_TYPES.CITIZEN,
          action: 'payment.failed',
          entityType: 'Payment',
          entityId: payment._id,
          summary: {
            ar: `فشل سداد إيصال #${payment.paymentNumber}`,
            en: `Simulated payment #${payment.paymentNumber} failed`,
          },
          meta: auditMeta,
        },
        session
      );

      await notifyPersonCitizen(
        {
          personId: payment.payerPersonId,
          templateKey: 'payment.failed',
          params: { paymentNumber: payment.paymentNumber },
          link: `/portal/payments/${payment._id}/checkout`,
        },
        session
      );

      return formatPaymentResponse(payment);
    }

    const { providerReference } = await provider.simulateConfirmation(payment);
    await confirmPaymentInTransaction(
      payment,
      {
        providerReference,
        actorUserId: userId,
        actorType: ACCOUNT_TYPES.CITIZEN,
      },
      auditMeta,
      session
    );

    const populated = await Payment.findById(payment._id)
      .session(session)
      .populate({ path: 'applicationId', select: '_id applicationNumber type status' })
      .lean();

    return formatPaymentResponse(populated);
  });
}

export async function collectCashPaymentInSession(
  {
    applicationId,
    appointmentId = null,
    purpose = PAYMENT_PURPOSES.APPLICATION_FEE,
    staffUserId,
    staffPersonId,
    idempotencyKey,
  },
  auditMeta,
  session
) {
  const application = await Application.findById(applicationId).session(session);
  if (!application) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
  }

  if (String(application.applicantPersonId) === String(staffPersonId)) {
    throw new AppError(
      403,
      ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
      'Staff members cannot collect payments on their own applications'
    );
  }

  let items = [];
  let paymentApplicationId = application._id;
  let linkedAppointment = null;

  if (purpose === PAYMENT_PURPOSES.APPLICATION_FEE) {
    items = await computeSubmissionFeeItems(application, session);
  } else if (purpose === PAYMENT_PURPOSES.LICENSE_FEE) {
    items = [await computeLicenseFeeItem(application, session)];
  } else if (purpose === PAYMENT_PURPOSES.TEST_FEE) {
    const resolved = await computeTestFeeItems({ application, appointmentId }, session);
    linkedAppointment = resolved.appointment;
    items = resolved.items;
    if (linkedAppointment.retakeApplicationId) {
      paymentApplicationId = linkedAppointment.retakeApplicationId;
    }
  } else {
    throw new AppError(422, ERROR_CODES.NOTHING_PAYABLE, 'Unsupported payment purpose');
  }

  // Cancel any leftover pending online payment for these items
  await Payment.updateMany(
    {
      applicationId: paymentApplicationId,
      status: PAYMENT_STATUS.PENDING,
      'items.purpose': purpose,
    },
    { $set: { status: PAYMENT_STATUS.CANCELLED, updatedBy: staffUserId } },
    { session }
  );

  const payment = await createPaidCashPaymentInSession(
    {
      applicationId: paymentApplicationId,
      payerPersonId: application.applicantPersonId,
      items,
      staffUserId,
      idempotencyKey,
    },
    session
  );

  if (linkedAppointment) {
    linkedAppointment.paymentId = payment._id;
    await linkedAppointment.save({ session });
  }

  await settlePaymentTargetsInTransaction(payment, staffUserId, session);

  await recordActivity(
    {
      actorUserId: staffUserId,
      actorAccountType: ACCOUNT_TYPES.STAFF,
      action: 'payment.cash_collected',
      entityType: 'Payment',
      entityId: payment._id,
      summary: {
        ar: `تحصيل نقدي بالوحدة — إيصال #${payment.paymentNumber}`,
        en: `Collected cash at counter — Receipt #${payment.paymentNumber}`,
      },
      changes: { after: { amountPiasters: payment.amountPiasters } },
      meta: auditMeta,
    },
    session
  );

  await notifyPersonCitizen(
    {
      personId: payment.payerPersonId,
      templateKey: 'payment.paid',
      params: {
        paymentNumber: payment.paymentNumber,
        amountPiasters: payment.amountPiasters,
      },
      link: `/portal/payments/${payment._id}/checkout`,
    },
    session
  );

  return payment;
}

export async function collectCashPayment(params, auditMeta) {
  return withTransaction(async (session) => {
    const payment = await collectCashPaymentInSession(params, auditMeta, session);

    const populated = await Payment.findById(payment._id)
      .session(session)
      .populate({ path: 'applicationId', select: '_id applicationNumber type status' })
      .lean();

    return formatPaymentResponse(populated, true);
  });
}

export async function refundPayment(paymentId, { reason }, staffUserId, auditMeta) {
  return withTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Payment not found');
    }

    if (payment.status !== PAYMENT_STATUS.PAID) {
      throw new AppError(
        422,
        ERROR_CODES.INVALID_PAYMENT_STATE,
        'Only paid receipts can be refunded'
      );
    }

    payment.status = PAYMENT_STATUS.REFUNDED;
    payment.refund = {
      at: new Date(),
      by: staffUserId,
      reason,
      providerReference: `REF-${payment.paymentNumber}`,
    };
    payment.updatedBy = staffUserId;
    await payment.save({ session });

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'payment.refunded',
        entityType: 'Payment',
        entityId: payment._id,
        summary: {
          ar: `استرداد مبلغ إيصال #${payment.paymentNumber}`,
          en: `Refunded payment #${payment.paymentNumber}`,
        },
        changes: { reason, amountPiasters: payment.amountPiasters },
        meta: auditMeta,
      },
      session
    );

    return formatPaymentResponse(payment, true);
  });
}

export async function listPayments({ filter = {}, page = 1, limit = 20, permissionsSet = new Set(), forceSensitive = false }) {
  const skip = (page - 1) * limit;
  const includeSensitive =
    forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);

  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'applicationId', select: '_id applicationNumber type status' })
      .populate({ path: 'payerPersonId', select: '_id personNumber nationalId name' })
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return {
    items: items.map((p) => formatPaymentResponse(p, includeSensitive)),
    total,
  };
}

export async function getPaymentDetails(paymentId, { personId = null, permissionsSet = new Set(), forceSensitive = false }) {
  const query = { _id: paymentId };
  if (personId) {
    query.payerPersonId = personId;
  }

  const payment = await Payment.findOne(query)
    .populate({ path: 'applicationId', select: '_id applicationNumber type status' })
    .populate({ path: 'payerPersonId', select: '_id personNumber nationalId name' })
    .lean();

  if (!payment) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Payment not found');
  }

  const includeSensitive =
    forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  return formatPaymentResponse(payment, includeSensitive);
}
