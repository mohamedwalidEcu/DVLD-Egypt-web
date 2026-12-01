import {
  ACCOUNT_TYPES,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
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
import { buildFullName, maskNationalId, maskPhone } from '../people/people.service.js';
import { Setting } from '../reference/setting.model.js';
import { InternationalLicense } from './internationalLicense.model.js';
import { License } from './license.model.js';
import { evaluateIssuanceChecklist } from './licenses.service.js';

function addCalendarYears(date, years) {
  const result = new Date(date);
  result.setUTCFullYear(result.getUTCFullYear() + years);
  return result;
}

export function formatInternationalLicenseResponse(doc, includeSensitive = false) {
  if (!doc) return null;
  const person = doc.personId && typeof doc.personId === 'object' ? doc.personId : null;
  const driver = doc.driverId && typeof doc.driverId === 'object' ? doc.driverId : null;
  const localLic =
    doc.issuedUsingLocalLicenseId && typeof doc.issuedUsingLocalLicenseId === 'object'
      ? doc.issuedUsingLocalLicenseId
      : null;

  const isExpired = new Date(doc.expirationDate).getTime() < Date.now();
  const derivedStatus = !doc.isActive ? 'inactive' : isExpired ? 'expired' : 'active';

  return {
    id: String(doc._id),
    internationalLicenseNumber: doc.internationalLicenseNumber,
    applicationId: String(doc.applicationId),
    driverId: driver ? String(driver._id) : String(doc.driverId),
    driverNumber: driver ? driver.driverNumber : null,
    issuedUsingLocalLicenseId: localLic
      ? String(localLic._id)
      : String(doc.issuedUsingLocalLicenseId),
    localLicenseNumber: localLic ? localLic.licenseNumber : null,
    personId: person ? String(person._id) : String(doc.personId),
    holder: person
      ? {
          id: String(person._id),
          personNumber: person.personNumber,
          fullName: buildFullName(person.name),
          fullNameEn: buildFullName(person.nameEn),
          nationalId: includeSensitive ? person.nationalId : maskNationalId(person.nationalId),
          phone: includeSensitive ? person.phone : maskPhone(person.phone),
          photoFileId: person.photoFileId ? String(person.photoFileId) : null,
        }
      : null,
    issueDate: doc.issueDate,
    expirationDate: doc.expirationDate,
    notes: doc.notes || '',
    isActive: Boolean(doc.isActive),
    derivedStatus,
    deactivation: doc.deactivation?.at ? doc.deactivation : null,
    createdAt: doc.createdAt,
  };
}

/**
 * T10: Issues an International Driving License capped at local Class 3 expiry (D-12),
 * superseding any previously active international license atomically.
 */
export async function issueInternationalLicense(
  { applicationId, notes = '' },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const application = await Application.findById(applicationId).session(session);
    if (!application) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
    }

    if (application.type !== APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE) {
      throw new AppError(
        422,
        ERROR_CODES.NOT_ELIGIBLE,
        'Application is not an International License request'
      );
    }

    if (String(application.applicantPersonId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff members cannot issue international licenses for their own applications'
      );
    }

    const checklist = await evaluateIssuanceChecklist(application._id, session);
    if (!checklist.ready) {
      let code = ERROR_CODES.ISSUANCE_CONDITIONS_NOT_MET;
      if (!checklist.checks.identityVerified) code = ERROR_CODES.IDENTITY_NOT_VERIFIED;
      else if (!checklist.checks.applicationFeePaid) code = ERROR_CODES.PAYMENT_REQUIRED;
      else if (!checklist.checks.latinNamePresent) code = ERROR_CODES.LATIN_NAME_REQUIRED;
      throw new AppError(
        422,
        code,
        'International license issuance conditions are not all met',
        checklist.failedChecks.map((field) => ({ field, code }))
      );
    }

    const sourceLicense = await License.findById(application.sourceLicenseId).session(session);
    const validitySetting = await Setting.findOne({ key: 'internationalLicense.validityYears' })
      .session(session)
      .lean();
    const validityYears = Number(validitySetting?.value ?? 1);

    const now = new Date();
    const candidateExpiry = addCalendarYears(now, validityYears);
    // Approved D-12: International license expiry cannot exceed local Class 3 license expiry
    const cappedExpiry = new Date(
      Math.min(candidateExpiry.getTime(), new Date(sourceLicense.expirationDate).getTime())
    );

    // Supersede any existing active international license before creating the new one
    await InternationalLicense.updateMany(
      { driverId: sourceLicense.driverId, isActive: true },
      {
        $set: {
          isActive: false,
          deactivation: {
            at: now,
            by: staffUserId,
            reason: 'superseded',
          },
          updatedBy: staffUserId,
        },
      },
      { session }
    );

    const intlNumber = await getNextSequence('internationalLicense', session, 700001);
    const [createdIntl] = await InternationalLicense.create(
      [
        {
          internationalLicenseNumber: intlNumber,
          applicationId: application._id,
          driverId: sourceLicense.driverId,
          personId: application.applicantPersonId,
          issuedUsingLocalLicenseId: sourceLicense._id,
          issueDate: now,
          expirationDate: cappedExpiry,
          notes: notes.trim(),
          isActive: true,
          createdBy: staffUserId,
          updatedBy: staffUserId,
        },
      ],
      { session }
    );

    applyStatusTransition(
      application,
      APPLICATION_STATUS.COMPLETED,
      staffUserId,
      `Issued International License #${intlNumber}`
    );
    application.updatedBy = staffUserId;
    await application.save({ session });

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'international_license.issued',
        entityType: 'InternationalLicense',
        entityId: createdIntl._id,
        summary: {
          ar: `إصدار رخصة قيادة دولية رقم #${intlNumber}`,
          en: `Issued international driving license #${intlNumber}`,
        },
        changes: {
          after: {
            internationalLicenseNumber: intlNumber,
            localLicenseNumber: sourceLicense.licenseNumber,
            expirationDate: cappedExpiry,
          },
        },
        meta: auditMeta,
      },
      session
    );

    await notifyPersonCitizen(
      {
        personId: application.applicantPersonId,
        templateKey: 'license.issued',
        params: {
          licenseNumber: intlNumber,
          licenseType: 'international',
        },
        link: '/portal/licenses',
      },
      session
    );

    const populated = await InternationalLicense.findById(createdIntl._id)
      .session(session)
      .populate({
        path: 'personId',
        select: '_id personNumber nationalId name nameEn phone photoFileId',
      })
      .populate({ path: 'driverId', select: '_id driverNumber' })
      .populate({ path: 'issuedUsingLocalLicenseId', select: '_id licenseNumber' })
      .lean();

    return formatInternationalLicenseResponse(populated, true);
  });
}

export async function listInternationalLicenses({
  query = {},
  personId = null,
  page = 1,
  limit = 20,
  permissionsSet = new Set(),
  forceSensitive = false,
}) {
  const filter = {};
  if (personId) filter.personId = personId;
  if (query.internationalLicenseNumber && /^\d+$/.test(String(query.internationalLicenseNumber))) {
    filter.internationalLicenseNumber = Number(query.internationalLicenseNumber);
  }

  const includeSensitive = forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    InternationalLicense.find(filter)
      .sort({ issueDate: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'personId',
        select: '_id personNumber nationalId name nameEn phone photoFileId',
      })
      .populate({ path: 'driverId', select: '_id driverNumber' })
      .populate({ path: 'issuedUsingLocalLicenseId', select: '_id licenseNumber' })
      .lean(),
    InternationalLicense.countDocuments(filter),
  ]);

  return {
    items: items.map((doc) => formatInternationalLicenseResponse(doc, includeSensitive)),
    total,
  };
}
