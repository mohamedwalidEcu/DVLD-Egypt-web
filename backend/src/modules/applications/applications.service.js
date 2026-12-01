import {
  ACCOUNT_TYPES,
  APPLICATION_CHANNELS,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  DOCUMENT_STATUSES,
  PAYMENT_PURPOSES,
  PAYMENT_STATUS,
  PERMISSIONS,
} from '../../config/constants.js';
import { getNextSequence } from '../../shared/database/counters.model.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { toAsciiDigits } from '../../shared/utils/arabicNormalize.js';
import { recordActivity } from '../audit/audit.service.js';
import { notifyPersonCitizen } from '../notifications/notifications.service.js';
import { DocumentRecord } from '../documents/document.model.js';
import { Payment } from '../payments/payment.model.js';
import {
  createPaidCashPaymentInSession,
  createPendingOnlinePaymentInSession,
  formatPaymentResponse,
} from '../payments/payments.service.js';
import { buildFullName, maskNationalId, maskPhone } from '../people/people.service.js';
import { Person } from '../people/person.model.js';
import {
  cancelOpenAppointmentsForApplicationInSession,
  computeApplicationTestProgress,
} from '../testing/testing.helpers.js';
import { autoAssignForApplicationCurrentStepInSession } from '../testing/appointments.service.js';
import { TestAppointment } from '../testing/testAppointment.model.js';
import { evaluateIssuanceChecklist } from '../licensing/licenses.service.js';
import { User } from '../users/user.model.js';
import {
  Application,
  APPLICATION_DISCRIMINATOR_MODELS,
} from './application.model.js';
import {
  buildActiveApplicationKey,
  checkApplicationEligibility,
} from './eligibilityEngine.js';
import {
  applyStatusTransition,
  getApprovalTargetStatus,
  isFinalStatus,
  toOriginalApplicationStatus,
} from './statusMachine.js';

export function formatApplicationResponse(app, includeSensitive = false) {
  if (!app) return null;
  const person =
    app.applicantPersonId && typeof app.applicantPersonId === 'object'
      ? app.applicantPersonId
      : null;
  const appType =
    app.applicationTypeId && typeof app.applicationTypeId === 'object'
      ? app.applicationTypeId
      : null;
  const licenseClass =
    app.licenseClassId && typeof app.licenseClassId === 'object' ? app.licenseClassId : null;

  return {
    id: String(app._id),
    applicationNumber: app.applicationNumber,
    type: app.type,
    applicationType: appType
      ? {
          id: String(appType._id),
          code: appType.code,
          title: appType.title,
        }
      : { id: String(app.applicationTypeId), code: app.type },
    licenseClass: licenseClass
      ? {
          id: String(licenseClass._id),
          code: licenseClass.code,
          name: licenseClass.name,
          feePiasters: licenseClass.feePiasters,
          validityYears: licenseClass.validityYears,
        }
      : app.licenseClassId
      ? { id: String(app.licenseClassId) }
      : null,
    sourceLicenseId: app.sourceLicenseId
      ? String(app.sourceLicenseId._id || app.sourceLicenseId)
      : null,
    detentionId: app.detentionId ? String(app.detentionId._id || app.detentionId) : null,
    applicant: person
      ? {
          id: String(person._id),
          personNumber: person.personNumber,
          fullName: buildFullName(person.name),
          nationalId: includeSensitive ? person.nationalId : maskNationalId(person.nationalId),
          phone: includeSensitive ? person.phone : maskPhone(person.phone),
        }
      : { id: String(app.applicantPersonId) },
    applicationDate: app.applicationDate,
    status: app.status,
    originalStatus: toOriginalApplicationStatus(app.status),
    lastStatusDate: app.lastStatusDate,
    statusHistory: app.statusHistory || [],
    channel: app.channel,
    fees: app.fees,
    reviewedAt: app.reviewedAt || null,
    rejectionReason: app.rejectionReason || null,
    cancellationReason: app.cancellationReason || null,
    documentIds: (app.documentIds || []).map((d) => (d._id ? String(d._id) : String(d))),
    notes: includeSensitive ? app.notes || '' : undefined,
    createdAt: app.createdAt,
  };
}

export async function submitApplication(
  {
    applicantPersonId,
    type = APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE,
    licenseClassId = null,
    sourceLicenseId = null,
    detentionId = null,
    documentIds = [],
    channel = APPLICATION_CHANNELS.PORTAL,
    actorUserId,
    actorAccountType,
    collectCashNow = false,
    notes = '',
    idempotencyKey = undefined,
  },
  auditMeta
) {
  const DIRECT_SUBMIT_TYPES = new Set([
    APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE,
    APPLICATION_TYPE_CODES.RENEW_LICENSE,
    APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE,
    APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE,
    APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE,
    APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE,
  ]);
  if (!DIRECT_SUBMIT_TYPES.has(type)) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      `${type} must be initiated through its dedicated workflow endpoint`
    );
  }

  return withTransaction(async (session) => {
    const person = await Person.findById(applicantPersonId).session(session).lean();
    if (!person || person.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Applicant person record not found');
    }

    const eligibility = await checkApplicationEligibility(
      { person, type, licenseClassId, sourceLicenseId, detentionId, channel },
      session
    );

    if (!eligibility.eligible) {
      const firstCode = eligibility.reasons[0]?.code || ERROR_CODES.NOT_ELIGIBLE;
      const status = firstCode === ERROR_CODES.DUPLICATE_OPEN_APPLICATION ? 409 : 422;
      throw new AppError(status, firstCode, 'Applicant is not eligible for this service', eligibility.reasons);
    }

    const { applicationType, licenseClass, sourceLicense, detention } = eligibility;
    const uniqueDocIds = [...new Set(documentIds.map(String))];

    let validatedDocs = [];
    if (uniqueDocIds.length > 0) {
      validatedDocs = await DocumentRecord.find({
        _id: { $in: uniqueDocIds },
        personId: person._id,
        status: { $ne: DOCUMENT_STATUSES.REJECTED },
      })
        .session(session)
        .lean();

      if (validatedDocs.length !== uniqueDocIds.length) {
        throw new AppError(
          422,
          ERROR_CODES.DOCUMENTS_MISSING,
          'One or more attached documents are invalid or belong to another person'
        );
      }
    }

    // Online portal submissions must attach every required document type
    if (channel === APPLICATION_CHANNELS.PORTAL && applicationType.requiredDocuments?.length > 0) {
      const attachedTypes = new Set(validatedDocs.map((d) => d.type));
      const missingTypes = applicationType.requiredDocuments.filter((reqType) => !attachedTypes.has(reqType));
      if (missingTypes.length > 0) {
        throw new AppError(
          422,
          ERROR_CODES.DOCUMENTS_MISSING,
          'Required supporting documents are missing',
          missingTypes.map((docType) => ({ field: 'documentIds', code: 'DOCUMENTS_MISSING', docType }))
        );
      }
    }

    const applicationNumber = await getNextSequence('application', session, 20260001);
    const activeKey = buildActiveApplicationKey({
      type,
      applicantPersonId: String(person._id),
      licenseClassId: licenseClass ? String(licenseClass._id) : null,
      sourceLicenseId: sourceLicense ? String(sourceLicense._id) : null,
      detentionId: detention ? String(detention._id) : null,
    });

    const isImmediateCash =
      channel === APPLICATION_CHANNELS.COUNTER && Boolean(collectCashNow);
    const initialStatus = isImmediateCash
      ? APPLICATION_STATUS.SUBMITTED
      : APPLICATION_STATUS.PENDING_PAYMENT;

    const discriminatorFields = {};
    if (type === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE) {
      discriminatorFields.licenseClassId = licenseClass._id;
    } else if (type === APPLICATION_TYPE_CODES.RENEW_LICENSE) {
      discriminatorFields.sourceLicenseId = sourceLicense._id;
      discriminatorFields.licenseClassId = licenseClass._id;
    } else if (type === APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE) {
      discriminatorFields.detentionId = detention._id;
      discriminatorFields.sourceLicenseId = detention.licenseId;
    } else if (sourceLicense) {
      discriminatorFields.sourceLicenseId = sourceLicense._id;
    }

    const now = new Date();
    const Model = APPLICATION_DISCRIMINATOR_MODELS[type];

    const [createdApp] = await Model.create(
      [
        {
          applicationNumber,
          applicationTypeId: applicationType._id,
          applicantPersonId: person._id,
          ...discriminatorFields,
          applicationDate: now,
          status: initialStatus,
          lastStatusDate: now,
          statusHistory: [
            {
              from: null,
              to: initialStatus,
              at: now,
              by: actorUserId,
              reason: isImmediateCash ? 'Counter submission with immediate cash payment' : null,
            },
          ],
          channel,
          fees: {
            applicationFeePiasters: applicationType.feePiasters,
            paidApplicationFeePiasters: isImmediateCash ? applicationType.feePiasters : 0,
          },
          activeKey,
          documentIds: uniqueDocIds,
          notes: channel === APPLICATION_CHANNELS.COUNTER ? notes : '',
          createdBy: actorUserId,
          updatedBy: actorUserId,
        },
      ],
      { session }
    );

    const paymentItems = [
      {
        purpose: PAYMENT_PURPOSES.APPLICATION_FEE,
        target: { kind: 'application', id: createdApp._id },
        amountPiasters: applicationType.feePiasters,
        description: applicationType.title,
      },
    ];
    if (type === APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE && detention) {
      paymentItems.push({
        purpose: PAYMENT_PURPOSES.DETENTION_FINE,
        target: { kind: 'detention', id: detention._id },
        amountPiasters: detention.fineFeesPiasters,
        description: {
          ar: 'غرامة فك حجز رخصة القيادة',
          en: 'Detained license release fine',
        },
      });
    }

    let paymentDoc = null;
    if (isImmediateCash) {
      paymentDoc = await createPaidCashPaymentInSession(
        {
          applicationId: createdApp._id,
          payerPersonId: person._id,
          items: paymentItems,
          staffUserId: actorUserId,
          idempotencyKey: idempotencyKey ? `${idempotencyKey}-pay` : undefined,
        },
        session
      );
    } else {
      paymentDoc = await createPendingOnlinePaymentInSession(
        {
          applicationId: createdApp._id,
          payerPersonId: person._id,
          items: paymentItems,
          actorUserId,
          idempotencyKey: idempotencyKey ? `${idempotencyKey}-pay` : undefined,
        },
        session
      );
    }

    await recordActivity(
      {
        actorUserId,
        actorAccountType,
        action: 'application.submitted',
        entityType: 'Application',
        entityId: createdApp._id,
        summary: {
          ar: `تقديم طلب #${createdApp.applicationNumber} (${applicationType.title.ar})`,
          en: `Submitted application #${createdApp.applicationNumber} (${applicationType.title.en})`,
        },
        changes: {
          after: {
            applicationNumber: createdApp.applicationNumber,
            type,
            channel,
            status: initialStatus,
          },
        },
        meta: auditMeta,
      },
      session
    );

    if (isImmediateCash) {
      await notifyPersonCitizen(
        {
          personId: person._id,
          templateKey: 'application.status_changed',
          params: {
            applicationNumber: createdApp.applicationNumber,
            status: initialStatus,
            serviceCode: type,
          },
          link: `/portal/applications/${createdApp._id}`,
        },
        session
      );
    }

    const populated = await Application.findById(createdApp._id)
      .session(session)
      .populate({ path: 'applicationTypeId', select: '_id code title' })
      .populate({ path: 'licenseClassId', select: '_id code name feePiasters validityYears' })
      .populate({ path: 'applicantPersonId', select: '_id personNumber nationalId name phone' })
      .lean();

    return {
      application: formatApplicationResponse(populated, true),
      pendingPaymentId: paymentDoc.status === PAYMENT_STATUS.PENDING ? String(paymentDoc._id) : null,
      payment: formatPaymentResponse(paymentDoc, true),
    };
  });
}

export async function listApplications({
  query = {},
  page = 1,
  limit = 20,
  applicantPersonId = null,
  permissionsSet = new Set(),
  forceSensitive = false,
}) {
  const filter = {};
  if (applicantPersonId) {
    filter.applicantPersonId = applicantPersonId;
  } else if (query.nationalId) {
    const cleanNid = toAsciiDigits(query.nationalId).replace(/\s+/g, '');
    const person = await Person.findOne({ nationalId: cleanNid }).select('_id').lean();
    if (!person) {
      return { items: [], total: 0 };
    }
    filter.applicantPersonId = person._id;
  }

  if (query.applicationNumber) {
    const num = Number(toAsciiDigits(query.applicationNumber).replace(/\D/g, ''));
    if (num > 0) filter.applicationNumber = num;
  }
  if (query.status) filter.status = query.status;
  if (query.type) filter.type = query.type;
  if (query.channel) filter.channel = query.channel;

  const skip = (page - 1) * limit;
  const includeSensitive =
    forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);

  const [items, total] = await Promise.all([
    Application.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'applicationTypeId', select: '_id code title' })
      .populate({ path: 'licenseClassId', select: '_id code name feePiasters validityYears' })
      .populate({ path: 'applicantPersonId', select: '_id personNumber nationalId name phone' })
      .lean(),
    Application.countDocuments(filter),
  ]);

  return {
    items: items.map((a) => formatApplicationResponse(a, includeSensitive)),
    total,
  };
}

export async function getApplicationDetails(
  applicationId,
  { citizenPersonId = null, permissionsSet = new Set() }
) {
  const query = { _id: applicationId };
  if (citizenPersonId) {
    query.applicantPersonId = citizenPersonId;
  }

  const app = await Application.findOne(query)
    .populate({ path: 'applicationTypeId', select: '_id code title requiredDocuments' })
    .populate({ path: 'licenseClassId', select: '_id code name feePiasters validityYears minimumAge' })
    .populate({
      path: 'applicantPersonId',
      select: '_id personNumber nationalId name dateOfBirth gender phone email address photoFileId',
    })
    .populate({
      path: 'documentIds',
      populate: { path: 'fileId', select: '_id originalName mimeType sizeBytes' },
    })
    .populate({ path: 'reviewedBy', select: '_id username' })
    .lean();

  if (!app) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
  }

  const includeSensitive =
    Boolean(citizenPersonId) || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);

  const apptDocs = await TestAppointment.find({ applicationId: app._id })
    .select('paymentId')
    .lean();
  const apptPaymentIds = apptDocs.map((a) => a.paymentId).filter(Boolean);

const ISSUABLE_APP_TYPES = new Set([
  APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE,
  APPLICATION_TYPE_CODES.RENEW_LICENSE,
  APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE,
  APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE,
  APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE,
  APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE,
]);

  const [payments, citizenUser, personAllDocs, testProgress, issuanceChecklist] = await Promise.all([
    Payment.find({
      $or: [{ applicationId: app._id }, ...(apptPaymentIds.length ? [{ _id: { $in: apptPaymentIds } }] : [])],
    })
      .sort({ createdAt: -1 })
      .lean(),
    User.findOne({
      personId: app.applicantPersonId?._id || app.applicantPersonId,
      accountType: ACCOUNT_TYPES.CITIZEN,
      isArchived: false,
    })
      .select('identityVerification')
      .lean(),
    DocumentRecord.find({ personId: app.applicantPersonId?._id || app.applicantPersonId })
      .populate({ path: 'fileId', select: '_id originalName mimeType sizeBytes' })
      .sort({ createdAt: -1 })
      .lean(),
    computeApplicationTestProgress(app),
    ISSUABLE_APP_TYPES.has(app.type) ? evaluateIssuanceChecklist(app._id) : Promise.resolve(null),
  ]);

  return {
    ...formatApplicationResponse(app, includeSensitive),
    identityVerification: citizenUser?.identityVerification || null,
    reviewedBy: app.reviewedBy ? { id: String(app.reviewedBy._id), username: app.reviewedBy.username } : null,
    testProgress,
    issuanceChecklist: issuanceChecklist
      ? {
          ready: issuanceChecklist.ready,
          failedChecks: issuanceChecklist.failedChecks,
          checks: issuanceChecklist.checks,
          classFeePiasters: issuanceChecklist.classFeePiasters,
          fineFeesPiasters: issuanceChecklist.fineFeesPiasters || 0,
          paidClassFeePiasters: issuanceChecklist.paidClassFeePiasters,
          suggestedNotes: issuanceChecklist.suggestedNotes,
          requiresOldLicenseSurrender: Boolean(issuanceChecklist.requiresOldLicenseSurrender),
        }
      : null,
    documents: (app.documentIds?.length ? app.documentIds : personAllDocs).map((d) => ({
      id: String(d._id),
      type: d.type,
      status: d.status,
      rejectionReason: d.rejectionReason || null,
      file: d.fileId
        ? {
            id: String(d.fileId._id),
            originalName: d.fileId.originalName,
            mimeType: d.fileId.mimeType,
            sizeBytes: d.fileId.sizeBytes,
          }
        : null,
      createdAt: d.createdAt,
    })),
    payments: payments.map((p) => formatPaymentResponse(p, includeSensitive)),
  };
}

export async function reviewApplication(
  applicationId,
  { decision, reason = null },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const app = await Application.findById(applicationId).session(session);
    if (!app) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
    }

    if (String(app.applicantPersonId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff members cannot review their own applications'
      );
    }

    if (decision === 'approve') {
      if (app.status !== APPLICATION_STATUS.SUBMITTED) {
        throw new AppError(
          409,
          ERROR_CODES.INVALID_STATUS_TRANSITION,
          'Only submitted applications can be approved'
        );
      }

      const targetStatus = getApprovalTargetStatus(app.type);
      applyStatusTransition(app, targetStatus, staffUserId);
      app.reviewedBy = staffUserId;
      app.reviewedAt = new Date();
      app.updatedBy = staffUserId;
      await app.save({ session });

      await recordActivity(
        {
          actorUserId: staffUserId,
          actorAccountType: ACCOUNT_TYPES.STAFF,
          action: 'application.approved',
          entityType: 'Application',
          entityId: app._id,
          summary: {
            ar: `اعتماد الطلب #${app.applicationNumber}`,
            en: `Approved application #${app.applicationNumber}`,
          },
          meta: auditMeta,
        },
        session
      );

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

      if (app.status === APPLICATION_STATUS.IN_PROGRESS) {
        await autoAssignForApplicationCurrentStepInSession(app, staffUserId, auditMeta, session);
      }
    } else {
      if (isFinalStatus(app.status)) {
        throw new AppError(
          409,
          ERROR_CODES.INVALID_STATUS_TRANSITION,
          'Closed application cannot be rejected'
        );
      }

      applyStatusTransition(app, APPLICATION_STATUS.REJECTED, staffUserId, reason);
      app.reviewedBy = staffUserId;
      app.reviewedAt = new Date();
      app.rejectionReason = reason;
      app.updatedBy = staffUserId;
      await app.save({ session });

      await cancelOpenAppointmentsForApplicationInSession(
        app._id,
        staffUserId,
        reason,
        session
      );

      await Payment.updateMany(
        { applicationId: app._id, status: PAYMENT_STATUS.PENDING },
        { $set: { status: PAYMENT_STATUS.CANCELLED, updatedBy: staffUserId } },
        { session }
      );

      await recordActivity(
        {
          actorUserId: staffUserId,
          actorAccountType: ACCOUNT_TYPES.STAFF,
          action: 'application.rejected',
          entityType: 'Application',
          entityId: app._id,
          summary: {
            ar: `رفض الطلب #${app.applicationNumber}`,
            en: `Rejected application #${app.applicationNumber}`,
          },
          changes: { reason },
          meta: auditMeta,
        },
        session
      );

      await notifyPersonCitizen(
        {
          personId: app.applicantPersonId,
          templateKey: 'application.status_changed',
          params: {
            applicationNumber: app.applicationNumber,
            status: app.status,
            serviceCode: app.type,
            reason,
          },
          link: `/portal/applications/${app._id}`,
        },
        session
      );
    }

    return formatApplicationResponse(app, true);
  });
}

export async function cancelApplication(
  applicationId,
  { reason = null },
  { userId, personId, accountType },
  auditMeta
) {
  return withTransaction(async (session) => {
    const query = { _id: applicationId };
    if (accountType === ACCOUNT_TYPES.CITIZEN) {
      query.applicantPersonId = personId;
    }

    const app = await Application.findOne(query).session(session);
    if (!app) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
    }

    if (
      accountType === ACCOUNT_TYPES.CITIZEN &&
      (app.status !== APPLICATION_STATUS.PENDING_PAYMENT ||
        (app.fees?.paidApplicationFeePiasters || 0) > 0)
    ) {
      throw new AppError(
        409,
        ERROR_CODES.INVALID_STATUS_TRANSITION,
        'Paid or processed applications cannot be cancelled by citizens'
      );
    }

    applyStatusTransition(app, APPLICATION_STATUS.CANCELLED, userId, reason);
    app.cancellationReason = reason || null;
    app.updatedBy = userId;
    await app.save({ session });

    await cancelOpenAppointmentsForApplicationInSession(app._id, userId, reason, session);

    await Payment.updateMany(
      { applicationId: app._id, status: PAYMENT_STATUS.PENDING },
      { $set: { status: PAYMENT_STATUS.CANCELLED, updatedBy: userId } },
      { session }
    );

    await recordActivity(
      {
        actorUserId: userId,
        actorAccountType: accountType,
        action: 'application.cancelled',
        entityType: 'Application',
        entityId: app._id,
        summary: {
          ar: `إلغاء الطلب #${app.applicationNumber}`,
          en: `Cancelled application #${app.applicationNumber}`,
        },
        changes: { reason },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: app.applicantPersonId,
        templateKey: 'application.status_changed',
        params: {
          applicationNumber: app.applicationNumber,
          status: app.status,
          serviceCode: app.type,
          reason,
        },
        link: `/portal/applications/${app._id}`,
      },
      session
    );

    return formatApplicationResponse(app, true);
  });
}
