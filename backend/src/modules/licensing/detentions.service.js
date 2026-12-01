import {
  ACCOUNT_TYPES,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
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
import { Payment } from '../payments/payment.model.js';
import { buildFullName, maskNationalId, maskPhone } from '../people/people.service.js';
import { DetainedLicense } from './detainedLicense.model.js';
import { License } from './license.model.js';
import { evaluateIssuanceChecklist } from './licenses.service.js';

export function formatDetentionResponse(det, includeSensitive = false) {
  if (!det) return null;
  const person = det.personId && typeof det.personId === 'object' ? det.personId : null;
  const license = det.licenseId && typeof det.licenseId === 'object' ? det.licenseId : null;

  return {
    id: String(det._id),
    detentionNumber: det.detentionNumber,
    licenseId: license ? String(license._id) : String(det.licenseId),
    licenseNumber: license ? license.licenseNumber : null,
    driverId: String(det.driverId),
    personId: person ? String(person._id) : String(det.personId),
    holder: person
      ? {
          id: String(person._id),
          personNumber: person.personNumber,
          fullName: buildFullName(person.name),
          nationalId: includeSensitive ? person.nationalId : maskNationalId(person.nationalId),
          phone: includeSensitive ? person.phone : maskPhone(person.phone),
        }
      : null,
    detainDate: det.detainDate,
    fineFeesPiasters: det.fineFeesPiasters,
    reason: det.reason,
    reasonCode: det.reasonCode,
    isReleased: Boolean(det.isReleased),
    releaseDate: det.releaseDate || null,
    releaseApplicationId: det.releaseApplicationId ? String(det.releaseApplicationId) : null,
    finePaymentId: det.finePaymentId ? String(det.finePaymentId) : null,
    createdAt: det.createdAt,
  };
}

/**
 * T8: Detains an active non-detained local driving license (staff only).
 */
export async function detainLicense(
  {
    licenseId = null,
    licenseNumber = null,
    fineFeesPiasters,
    reason,
    reasonCode = 'traffic_violation',
    detainDate = null,
  },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const query = licenseId
      ? { _id: licenseId }
      : { licenseNumber: Number(licenseNumber) };
    const license = await License.findOne(query).session(session);
    if (!license) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Driving license not found');
    }

    if (String(license.personId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff members cannot detain their own driving licenses'
      );
    }

    if (!license.isActive) {
      throw new AppError(
        422,
        ERROR_CODES.NOT_ELIGIBLE,
        'Inactive licenses cannot be detained'
      );
    }

    if (license.isDetained) {
      throw new AppError(409, ERROR_CODES.LICENSE_DETAINED, 'License is already detained');
    }

    const resolvedDetainDate = detainDate ? new Date(detainDate) : new Date();
    if (resolvedDetainDate.getTime() > Date.now() + 60_000) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'Detain date cannot be in the future'
      );
    }

    const detentionNumber = await getNextSequence('detention', session, 400001);
    const [createdDetention] = await DetainedLicense.create(
      [
        {
          detentionNumber,
          licenseId: license._id,
          driverId: license.driverId,
          personId: license.personId,
          detainDate: resolvedDetainDate,
          fineFeesPiasters,
          reason,
          reasonCode,
          detainedBy: staffUserId,
          isReleased: false,
          createdBy: staffUserId,
          updatedBy: staffUserId,
        },
      ],
      { session }
    );

    license.isDetained = true;
    license.updatedBy = staffUserId;
    await license.save({ session });

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'license.detained',
        entityType: 'DetainedLicense',
        entityId: createdDetention._id,
        summary: {
          ar: `حجز رخصة القيادة #${license.licenseNumber} — محضر حجز #${detentionNumber}`,
          en: `Detained license #${license.licenseNumber} (Detention #${detentionNumber})`,
        },
        changes: {
          after: {
            detentionNumber,
            licenseNumber: license.licenseNumber,
            fineFeesPiasters,
            reason,
          },
        },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: license.personId,
        templateKey: 'license.detained',
        params: {
          licenseNumber: license.licenseNumber,
          detentionNumber,
          fineFeesPiasters,
        },
        link: '/portal/licenses',
      },
      session
    );

    const populated = await DetainedLicense.findById(createdDetention._id)
      .session(session)
      .populate({ path: 'licenseId', select: '_id licenseNumber' })
      .populate({ path: 'personId', select: '_id personNumber nationalId name phone' })
      .lean();

    return formatDetentionResponse(populated, true);
  });
}

/**
 * T9: Releases a detained license once RELEASE_DETAINED_LICENSE application & fine are settled.
 */
export async function releaseDetainedLicense(
  { applicationId },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const application = await Application.findById(applicationId).session(session);
    if (!application) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
    }

    if (application.type !== APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE) {
      throw new AppError(
        422,
        ERROR_CODES.NOT_ELIGIBLE,
        'Application is not a license detention release request'
      );
    }

    if (String(application.applicantPersonId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff members cannot release their own detained licenses'
      );
    }

    const checklist = await evaluateIssuanceChecklist(application._id, session);
    if (!checklist.ready) {
      const code = !checklist.checks.finePaid || !checklist.checks.applicationFeePaid
        ? ERROR_CODES.PAYMENT_REQUIRED
        : ERROR_CODES.ISSUANCE_CONDITIONS_NOT_MET;
      throw new AppError(
        422,
        code,
        'Release conditions are not all satisfied',
        checklist.failedChecks.map((field) => ({ field, code }))
      );
    }

    const detention = await DetainedLicense.findById(application.detentionId).session(session);
    const license = await License.findById(detention.licenseId).session(session);
    const finePayment = await Payment.findOne({
      applicationId: application._id,
      status: PAYMENT_STATUS.PAID,
      'items.purpose': PAYMENT_PURPOSES.DETENTION_FINE,
    })
      .session(session)
      .lean();

    const now = new Date();
    detention.isReleased = true;
    detention.releaseDate = now;
    detention.releasedBy = staffUserId;
    detention.releaseApplicationId = application._id;
    detention.finePaymentId = finePayment ? finePayment._id : null;
    detention.updatedBy = staffUserId;
    await detention.save({ session });

    license.isDetained = false;
    license.updatedBy = staffUserId;
    await license.save({ session });

    applyStatusTransition(
      application,
      APPLICATION_STATUS.COMPLETED,
      staffUserId,
      `Released Detention #${detention.detentionNumber}`
    );
    application.updatedBy = staffUserId;
    await application.save({ session });

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'license.released',
        entityType: 'DetainedLicense',
        entityId: detention._id,
        summary: {
          ar: `فك حجز رخصة القيادة #${license.licenseNumber}`,
          en: `Released detained license #${license.licenseNumber}`,
        },
        changes: {
          after: {
            detentionNumber: detention.detentionNumber,
            licenseNumber: license.licenseNumber,
            applicationNumber: application.applicationNumber,
          },
        },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: license.personId,
        templateKey: 'license.released',
        params: {
          licenseNumber: license.licenseNumber,
          detentionNumber: detention.detentionNumber,
        },
        link: '/portal/licenses',
      },
      session
    );

    const populated = await DetainedLicense.findById(detention._id)
      .session(session)
      .populate({ path: 'licenseId', select: '_id licenseNumber' })
      .populate({ path: 'personId', select: '_id personNumber nationalId name phone' })
      .lean();

    return formatDetentionResponse(populated, true);
  });
}

export async function listDetentions({
  query = {},
  personId = null,
  page = 1,
  limit = 20,
  permissionsSet = new Set(),
  forceSensitive = false,
}) {
  const filter = {};
  if (personId) filter.personId = personId;
  if (query.isReleased === 'true' || query.isReleased === true) filter.isReleased = true;
  if (query.isReleased === 'false' || query.isReleased === false) filter.isReleased = false;
  if (query.detentionNumber && /^\d+$/.test(String(query.detentionNumber))) {
    filter.detentionNumber = Number(query.detentionNumber);
  }
  if (query.licenseNumber && /^\d+$/.test(String(query.licenseNumber))) {
    const lic = await License.findOne({ licenseNumber: Number(query.licenseNumber) })
      .select('_id')
      .lean();
    if (!lic) return { items: [], total: 0 };
    filter.licenseId = lic._id;
  }

  const includeSensitive = forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    DetainedLicense.find(filter)
      .sort({ isReleased: 1, detainDate: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'licenseId', select: '_id licenseNumber' })
      .populate({ path: 'personId', select: '_id personNumber nationalId name phone' })
      .lean(),
    DetainedLicense.countDocuments(filter),
  ]);

  return {
    items: items.map((d) => formatDetentionResponse(d, includeSensitive)),
    total,
  };
}
