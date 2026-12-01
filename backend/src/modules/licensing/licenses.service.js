import {
  ACCOUNT_TYPES,
  APPLICATION_STATUS,
  APPLICATION_TYPE_CODES,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  IDENTITY_VERIFICATION_STATUS,
  LICENSE_ISSUE_REASONS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUS,
  PERMISSIONS,
  TEST_RESULTS,
} from '../../config/constants.js';
import { getNextSequence } from '../../shared/database/counters.model.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { Application } from '../applications/application.model.js';
import { calculateAgeInCairo, hasLatinProfileName } from '../applications/eligibilityEngine.js';
import { applyStatusTransition } from '../applications/statusMachine.js';
import { recordActivity } from '../audit/audit.service.js';
import { notifyPersonCitizen } from '../notifications/notifications.service.js';
import { DocumentRecord } from '../documents/document.model.js';
import { Payment } from '../payments/payment.model.js';
import { buildFullName, maskNationalId, maskPhone } from '../people/people.service.js';
import { Person } from '../people/person.model.js';
import { LicenseClass } from '../reference/licenseClass.model.js';
import { TestType } from '../reference/testType.model.js';
import { Test } from '../testing/test.model.js';
import { getRequiredTestCodesForApplication } from '../testing/testing.helpers.js';
import { User } from '../users/user.model.js';
import { DetainedLicense } from './detainedLicense.model.js';
import { Driver } from './driver.model.js';
import { License } from './license.model.js';

export function computeDerivedLicenseStatus(license) {
  if (!license) return 'inactive';
  if (!license.isActive) return 'inactive';
  if (license.isDetained) return 'detained';
  if (new Date(license.expirationDate).getTime() < Date.now()) return 'expired';
  return 'active';
}

export function formatLicenseResponse(license, includeSensitive = false) {
  if (!license) return null;
  const person =
    license.personId && typeof license.personId === 'object' ? license.personId : null;
  const driver =
    license.driverId && typeof license.driverId === 'object' ? license.driverId : null;
  const licenseClass =
    license.licenseClassId && typeof license.licenseClassId === 'object'
      ? license.licenseClassId
      : null;

  return {
    id: String(license._id),
    licenseNumber: license.licenseNumber,
    applicationId: String(license.applicationId),
    driverId: driver ? String(driver._id) : String(license.driverId),
    driverNumber: driver ? driver.driverNumber : null,
    personId: person ? String(person._id) : String(license.personId),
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
    licenseClass: licenseClass
      ? {
          id: String(licenseClass._id),
          code: licenseClass.code,
          name: licenseClass.name,
          feePiasters: licenseClass.feePiasters,
          validityYears: licenseClass.validityYears,
          isInternationalEligible: Boolean(licenseClass.isInternationalEligible),
        }
      : { id: String(license.licenseClassId) },
    issueDate: license.issueDate,
    expirationDate: license.expirationDate,
    notes: license.notes || '',
    paidFeesPiasters: license.paidFeesPiasters,
    isActive: Boolean(license.isActive),
    isDetained: Boolean(license.isDetained),
    derivedStatus: computeDerivedLicenseStatus(license),
    issueReason: license.issueReason,
    replacesLicenseId: license.replacesLicenseId ? String(license.replacesLicenseId) : null,
    replacedByLicenseId: license.replacedByLicenseId ? String(license.replacedByLicenseId) : null,
    createdAt: license.createdAt,
  };
}

function addCalendarYears(date, years) {
  const result = new Date(date);
  result.setUTCFullYear(result.getUTCFullYear() + years);
  return result;
}

/**
 * Evaluates all issuance / release preconditions across Services 1 and 3-7.
 */
export async function evaluateIssuanceChecklist(applicationId, session = null) {
  const application = await Application.findById(applicationId).session(session).lean();
  if (!application) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
  }

  const statusReady = application.status === APPLICATION_STATUS.READY_FOR_ISSUANCE;
  const applicationFeePaid =
    (application.fees?.paidApplicationFeePiasters || 0) >=
    (application.fees?.applicationFeePiasters || 0);

  const [person, citizenUser] = await Promise.all([
    Person.findById(application.applicantPersonId).session(session).lean(),
    User.findOne({
      personId: application.applicantPersonId,
      accountType: ACCOUNT_TYPES.CITIZEN,
      isArchived: false,
    })
      .select('identityVerification')
      .session(session)
      .lean(),
  ]);

  const identityVerified = citizenUser
    ? citizenUser.identityVerification?.status === IDENTITY_VERIFICATION_STATUS.VERIFIED
    : application.channel === 'counter';

  if (application.type === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE) {
    const [licenseClass, acceptedDocs, requiredTypes, passedTests, classPayment, existingLicense] =
      await Promise.all([
        LicenseClass.findById(application.licenseClassId).session(session).lean(),
        DocumentRecord.find({
          personId: application.applicantPersonId,
          status: DOCUMENT_STATUSES.ACCEPTED,
        })
          .select('type')
          .session(session)
          .lean(),
        TestType.find({ code: { $in: getRequiredTestCodesForApplication(application.type) } })
          .sort({ sequence: 1 })
          .session(session)
          .lean(),
        Test.find({ applicationId: application._id, result: TEST_RESULTS.PASS })
          .sort({ conductedAt: 1 })
          .session(session)
          .lean(),
        Payment.findOne({
          applicationId: application._id,
          status: PAYMENT_STATUS.PAID,
          'items.purpose': PAYMENT_PURPOSES.LICENSE_FEE,
        })
          .session(session)
          .lean(),
        License.findOne({
          personId: application.applicantPersonId,
          licenseClassId: application.licenseClassId,
        })
          .session(session)
          .lean(),
      ]);

    const acceptedDocTypes = new Set(acceptedDocs.map((d) => d.type));
    const passedTypeIds = new Set(passedTests.map((t) => String(t.testTypeId)));

    const classFeePaid = Boolean(classPayment);
    const testsPassed = requiredTypes.every((tt) => passedTypeIds.has(String(tt._id)));
    const documentsAccepted =
      acceptedDocTypes.has(DOCUMENT_TYPES.NATIONAL_ID_COPY) &&
      acceptedDocTypes.has(DOCUMENT_TYPES.TRAINING_CERTIFICATE);
    const photoPresent = Boolean(person?.photoFileId);
    const ageEligible =
      Boolean(person && licenseClass) &&
      calculateAgeInCairo(person.dateOfBirth) >= licenseClass.minimumAge;
    const noPriorClassLicense = !existingLicense;

    const suggestedNotes = passedTests
      .map((t) => t.notes?.trim())
      .filter(Boolean)
      .join(' | ');

    const checks = {
      statusReady,
      applicationFeePaid,
      classFeePaid,
      testsPassed,
      documentsAccepted,
      identityVerified,
      photoPresent,
      ageEligible,
      noPriorClassLicense,
    };
    const failedChecks = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([key]) => key);

    return {
      ready: failedChecks.length === 0,
      failedChecks,
      checks,
      classFeePiasters: licenseClass?.feePiasters ?? 0,
      fineFeesPiasters: 0,
      paidClassFeePiasters: classPayment ? classPayment.amountPiasters : 0,
      requiresOldLicenseSurrender: false,
      suggestedNotes,
      person,
      licenseClass,
    };
  }

  if (application.type === APPLICATION_TYPE_CODES.RENEW_LICENSE) {
    const [sourceLicense, requiredTypes, passedTests, classPayment] = await Promise.all([
      License.findById(application.sourceLicenseId)
        .populate('licenseClassId')
        .session(session)
        .lean(),
      TestType.find({ code: { $in: getRequiredTestCodesForApplication(application.type) } })
        .sort({ sequence: 1 })
        .session(session)
        .lean(),
      Test.find({ applicationId: application._id, result: TEST_RESULTS.PASS })
        .sort({ conductedAt: 1 })
        .session(session)
        .lean(),
      Payment.findOne({
        applicationId: application._id,
        status: PAYMENT_STATUS.PAID,
        'items.purpose': PAYMENT_PURPOSES.LICENSE_FEE,
      })
        .session(session)
        .lean(),
    ]);

    const licenseClass = sourceLicense?.licenseClassId || null;
    const passedTypeIds = new Set(passedTests.map((t) => String(t.testTypeId)));
    const testsPassed = requiredTypes.every((tt) => passedTypeIds.has(String(tt._id)));
    const classFeePaid = Boolean(classPayment);
    const sourceLicenseValid = Boolean(
      sourceLicense && sourceLicense.isActive && !sourceLicense.isDetained
    );
    const suggestedNotes = [
      sourceLicense?.notes?.trim(),
      ...passedTests.map((t) => t.notes?.trim()),
    ]
      .filter(Boolean)
      .join(' | ');

    const checks = {
      statusReady,
      applicationFeePaid,
      classFeePaid,
      testsPassed,
      sourceLicenseValid,
      identityVerified,
    };
    const failedChecks = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([key]) => key);

    return {
      ready: failedChecks.length === 0,
      failedChecks,
      checks,
      classFeePiasters: licenseClass?.feePiasters ?? 0,
      fineFeesPiasters: 0,
      paidClassFeePiasters: classPayment ? classPayment.amountPiasters : 0,
      requiresOldLicenseSurrender: true,
      suggestedNotes,
      person,
      licenseClass,
      sourceLicense,
    };
  }

  if (
    application.type === APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE ||
    application.type === APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE
  ) {
    const sourceLicense = await License.findById(application.sourceLicenseId)
      .populate('licenseClassId')
      .session(session)
      .lean();
    const sourceLicenseValid = Boolean(
      sourceLicense &&
        sourceLicense.isActive &&
        !sourceLicense.isDetained &&
        new Date(sourceLicense.expirationDate).getTime() >= Date.now()
    );

    const checks = {
      statusReady,
      applicationFeePaid,
      sourceLicenseValid,
      identityVerified,
    };
    const failedChecks = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([key]) => key);

    return {
      ready: failedChecks.length === 0,
      failedChecks,
      checks,
      classFeePiasters: 0,
      fineFeesPiasters: 0,
      paidClassFeePiasters: 0,
      requiresOldLicenseSurrender:
        application.type === APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE,
      suggestedNotes: sourceLicense?.notes || '',
      person,
      licenseClass: sourceLicense?.licenseClassId || null,
      sourceLicense,
    };
  }

  if (application.type === APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE) {
    const [detention, finePayment] = await Promise.all([
      DetainedLicense.findById(application.detentionId).session(session).lean(),
      Payment.findOne({
        applicationId: application._id,
        status: PAYMENT_STATUS.PAID,
        'items.purpose': PAYMENT_PURPOSES.DETENTION_FINE,
      })
        .session(session)
        .lean(),
    ]);

    const detentionOpen = Boolean(detention && !detention.isReleased);
    const finePaid = Boolean(finePayment);

    const checks = {
      statusReady,
      applicationFeePaid,
      finePaid,
      detentionOpen,
    };
    const failedChecks = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([key]) => key);

    return {
      ready: failedChecks.length === 0,
      failedChecks,
      checks,
      classFeePiasters: 0,
      fineFeesPiasters: detention?.fineFeesPiasters ?? 0,
      paidClassFeePiasters: 0,
      requiresOldLicenseSurrender: false,
      suggestedNotes: '',
      person,
      detention,
    };
  }

  if (application.type === APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE) {
    const sourceLicense = await License.findById(application.sourceLicenseId)
      .populate('licenseClassId')
      .session(session)
      .lean();
    const sourceLicenseValid = Boolean(
      sourceLicense &&
        sourceLicense.isActive &&
        !sourceLicense.isDetained &&
        sourceLicense.licenseClassId?.isInternationalEligible &&
        new Date(sourceLicense.expirationDate).getTime() >= Date.now()
    );
    const latinNamePresent = hasLatinProfileName(person);

    const checks = {
      statusReady,
      applicationFeePaid,
      sourceLicenseValid,
      latinNamePresent,
      identityVerified,
    };
    const failedChecks = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([key]) => key);

    return {
      ready: failedChecks.length === 0,
      failedChecks,
      checks,
      classFeePiasters: 0,
      fineFeesPiasters: 0,
      paidClassFeePiasters: 0,
      requiresOldLicenseSurrender: false,
      suggestedNotes: '',
      person,
      licenseClass: sourceLicense?.licenseClassId || null,
      sourceLicense,
    };
  }

  throw new AppError(
    422,
    ERROR_CODES.NOT_ELIGIBLE,
    `Issuance checklist is not applicable to ${application.type}`
  );
}

/**
 * T6: Atomically issues a First-Time Local Driving License after passing all issuance-check guards.
 */
export async function issueLocalLicense(
  { applicationId, notes = null },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const application = await Application.findById(applicationId).session(session);
    if (!application) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
    }

    if (String(application.applicantPersonId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff members cannot issue licenses for their own applications'
      );
    }

    const checklist = await evaluateIssuanceChecklist(application._id, session);
    if (!checklist.ready) {
      const { checks, failedChecks } = checklist;
      let primaryCode = ERROR_CODES.ISSUANCE_CONDITIONS_NOT_MET;
      if (!checks.identityVerified) primaryCode = ERROR_CODES.IDENTITY_NOT_VERIFIED;
      else if (!checks.documentsAccepted) primaryCode = ERROR_CODES.DOCUMENTS_NOT_ACCEPTED;
      else if (!checks.classFeePaid || !checks.applicationFeePaid) primaryCode = ERROR_CODES.PAYMENT_REQUIRED;
      else if (!checks.noPriorClassLicense) primaryCode = ERROR_CODES.LICENSE_CLASS_ALREADY_HELD;
      else if (!checks.ageEligible) primaryCode = ERROR_CODES.AGE_BELOW_MINIMUM;

      throw new AppError(
        422,
        primaryCode,
        'License issuance conditions are not all met',
        failedChecks.map((check) => ({ field: check, code: primaryCode }))
      );
    }

    // Create Driver record if missing (OR-19)
    let driver = await Driver.findOne({ personId: application.applicantPersonId }).session(session);
    if (!driver) {
      const driverNumber = await getNextSequence('driver', session, 20001);
      const [createdDriver] = await Driver.create(
        [
          {
            driverNumber,
            personId: application.applicantPersonId,
            createdByUserId: staffUserId,
            createdBy: staffUserId,
            updatedBy: staffUserId,
          },
        ],
        { session }
      );
      driver = createdDriver;
    }

    const licenseNumber = await getNextSequence('license', session, 100001);
    const issueDate = new Date();
    const expirationDate = addCalendarYears(issueDate, checklist.licenseClass.validityYears);
    const resolvedNotes =
      notes !== null && notes !== undefined ? notes.trim() : checklist.suggestedNotes;

    const [createdLicense] = await License.create(
      [
        {
          licenseNumber,
          applicationId: application._id,
          driverId: driver._id,
          personId: application.applicantPersonId,
          licenseClassId: application.licenseClassId,
          issueDate,
          expirationDate,
          notes: resolvedNotes,
          paidFeesPiasters: checklist.paidClassFeePiasters,
          isActive: true,
          isDetained: false,
          issueReason: LICENSE_ISSUE_REASONS.FIRST_TIME,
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
      `Issued License #${licenseNumber}`
    );
    application.updatedBy = staffUserId;
    await application.save({ session });

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: 'license.issued',
        entityType: 'License',
        entityId: createdLicense._id,
        summary: {
          ar: `إصدار رخصة قيادة رقم #${licenseNumber}`,
          en: `Issued driving license #${licenseNumber}`,
        },
        changes: {
          after: {
            licenseNumber,
            driverNumber: driver.driverNumber,
            applicationNumber: application.applicationNumber,
            licenseClassCode: checklist.licenseClass.code,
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
          licenseNumber,
          licenseType: 'local',
        },
        link: '/portal/licenses',
      },
      session
    );

    const populated = await License.findById(createdLicense._id)
      .session(session)
      .populate({
        path: 'personId',
        select: '_id personNumber nationalId name nameEn phone photoFileId',
      })
      .populate({ path: 'driverId', select: '_id driverNumber' })
      .populate({
        path: 'licenseClassId',
        select: '_id code name feePiasters validityYears isInternationalEligible',
      })
      .lean();

    return formatLicenseResponse(populated, true);
  });
}

/**
 * T7: Atomically renews an expiring/expired license or replaces a lost/damaged license,
 * preserving full chain history and enforcing D-11 (replacements retain original expirationDate).
 */
export async function issueRenewedOrReplacedLicense(
  { applicationId, oldLicenseSurrendered = false, notes = null },
  { staffUserId, staffPersonId },
  auditMeta
) {
  return withTransaction(async (session) => {
    const application = await Application.findById(applicationId).session(session);
    if (!application) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application not found');
    }

    const ALLOWED_T7_TYPES = new Set([
      APPLICATION_TYPE_CODES.RENEW_LICENSE,
      APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE,
      APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE,
    ]);
    if (!ALLOWED_T7_TYPES.has(application.type)) {
      throw new AppError(
        422,
        ERROR_CODES.NOT_ELIGIBLE,
        'Application type is not eligible for renewal or replacement issuance'
      );
    }

    if (String(application.applicantPersonId) === String(staffPersonId)) {
      throw new AppError(
        403,
        ERROR_CODES.SELF_PROCESSING_FORBIDDEN,
        'Staff members cannot issue licenses for their own applications'
      );
    }

    const checklist = await evaluateIssuanceChecklist(application._id, session);
    if (!checklist.ready) {
      const { checks, failedChecks } = checklist;
      let primaryCode = ERROR_CODES.ISSUANCE_CONDITIONS_NOT_MET;
      if (!checks.identityVerified) primaryCode = ERROR_CODES.IDENTITY_NOT_VERIFIED;
      else if (checks.classFeePaid === false || !checks.applicationFeePaid) {
        primaryCode = ERROR_CODES.PAYMENT_REQUIRED;
      }
      throw new AppError(
        422,
        primaryCode,
        'Renewal/replacement issuance conditions are not all met',
        failedChecks.map((field) => ({ field, code: primaryCode }))
      );
    }

    // Physical card surrender check: mandatory on RENEW & DAMAGED; NEVER on LOST
    if (application.type === APPLICATION_TYPE_CODES.RENEW_LICENSE && !oldLicenseSurrendered) {
      throw new AppError(
        422,
        ERROR_CODES.EXPIRED_LICENSE_NOT_SURRENDERED,
        'Physical surrender of the old/expired license card must be confirmed'
      );
    }
    if (
      application.type === APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE &&
      !oldLicenseSurrendered
    ) {
      throw new AppError(
        422,
        ERROR_CODES.DAMAGED_LICENSE_NOT_SURRENDERED,
        'Physical surrender of the damaged license card must be confirmed'
      );
    }

    const oldLicense = await License.findById(application.sourceLicenseId).session(session);
    if (!oldLicense || !oldLicense.isActive) {
      throw new AppError(409, ERROR_CODES.CONCURRENT_MODIFICATION, 'Source license is no longer active');
    }

    const now = new Date();
    const isRenewal = application.type === APPLICATION_TYPE_CODES.RENEW_LICENSE;
    const isLost = application.type === APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE;

    const deactivationReason = isRenewal
      ? 'renewed'
      : isLost
      ? 'replaced_lost'
      : 'replaced_damaged';
    const issueReason = isRenewal
      ? LICENSE_ISSUE_REASONS.RENEWAL
      : isLost
      ? LICENSE_ISSUE_REASONS.LOST_REPLACEMENT
      : LICENSE_ISSUE_REASONS.DAMAGED_REPLACEMENT;

    oldLicense.isActive = false;
    oldLicense.deactivation = {
      at: now,
      by: staffUserId,
      reason: deactivationReason,
    };
    oldLicense.updatedBy = staffUserId;
    await oldLicense.save({ session });

    const licenseNumber = await getNextSequence('license', session, 100001);
    const expirationDate = isRenewal
      ? addCalendarYears(now, checklist.licenseClass.validityYears)
      : oldLicense.expirationDate; // Approved D-11: retain original expirationDate on Lost/Damaged

    const resolvedNotes =
      notes !== null && notes !== undefined ? notes.trim() : checklist.suggestedNotes;

    const newLicensePayload = {
      licenseNumber,
      applicationId: application._id,
      driverId: oldLicense.driverId,
      personId: oldLicense.personId,
      licenseClassId: oldLicense.licenseClassId,
      issueDate: now,
      expirationDate,
      notes: resolvedNotes,
      paidFeesPiasters: isRenewal ? checklist.paidClassFeePiasters : 0,
      isActive: true,
      isDetained: false,
      issueReason,
      replacesLicenseId: oldLicense._id,
      createdBy: staffUserId,
      updatedBy: staffUserId,
    };
    if (oldLicenseSurrendered && !isLost) {
      newLicensePayload.oldLicenseSurrendered = {
        confirmedBy: staffUserId,
        confirmedAt: now,
      };
    }

    const [createdLicense] = await License.create([newLicensePayload], { session });

    oldLicense.replacedByLicenseId = createdLicense._id;
    await oldLicense.save({ session });

    applyStatusTransition(
      application,
      APPLICATION_STATUS.COMPLETED,
      staffUserId,
      `Issued ${issueReason} License #${licenseNumber}`
    );
    application.updatedBy = staffUserId;
    await application.save({ session });

    await recordActivity(
      {
        actorUserId: staffUserId,
        actorAccountType: ACCOUNT_TYPES.STAFF,
        action: isRenewal ? 'license.renewed' : 'license.replaced',
        entityType: 'License',
        entityId: createdLicense._id,
        summary: {
          ar: `إصدار رخصة قيادة #${licenseNumber} (${isRenewal ? 'تجديد' : isLost ? 'بدل فاقد' : 'بدل تالف'})`,
          en: `Issued ${issueReason} license #${licenseNumber} replacing #${oldLicense.licenseNumber}`,
        },
        changes: {
          before: { oldLicenseNumber: oldLicense.licenseNumber },
          after: { newLicenseNumber: licenseNumber, issueReason, expirationDate },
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
          licenseNumber,
          licenseType: 'local',
        },
        link: '/portal/licenses',
      },
      session
    );

    const populated = await License.findById(createdLicense._id)
      .session(session)
      .populate({
        path: 'personId',
        select: '_id personNumber nationalId name nameEn phone photoFileId',
      })
      .populate({ path: 'driverId', select: '_id driverNumber' })
      .populate({
        path: 'licenseClassId',
        select: '_id code name feePiasters validityYears isInternationalEligible',
      })
      .lean();

    return formatLicenseResponse(populated, true);
  });
}

export async function listLicenses({
  query = {},
  page = 1,
  limit = 20,
  permissionsSet = new Set(),
  forceSensitive = false,
}) {
  const filter = {};
  if (query.personId) filter.personId = query.personId;
  if (query.driverId) filter.driverId = query.driverId;
  if (query.licenseNumber && /^\d+$/.test(query.licenseNumber)) {
    filter.licenseNumber = Number(query.licenseNumber);
  }
  if (query.nationalId && /^\d+$/.test(query.nationalId)) {
    const matchedPeople = await Person.find({
      nationalId: { $regex: `^${query.nationalId}` },
      isArchived: false,
    })
      .select('_id')
      .limit(50)
      .lean();
    filter.personId = { $in: matchedPeople.map((p) => p._id) };
  }

  const includeSensitive = forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    License.find(filter)
      .sort({ issueDate: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'personId',
        select: '_id personNumber nationalId name nameEn phone photoFileId',
      })
      .populate({ path: 'driverId', select: '_id driverNumber' })
      .populate({
        path: 'licenseClassId',
        select: '_id code name feePiasters validityYears isInternationalEligible',
      })
      .lean(),
    License.countDocuments(filter),
  ]);

  return {
    items: items.map((l) => formatLicenseResponse(l, includeSensitive)),
    total,
  };
}

export async function getLicenseDetails(
  licenseId,
  { personId = null, permissionsSet = new Set(), forceSensitive = false }
) {
  const query = { _id: licenseId };
  if (personId) query.personId = personId;

  const license = await License.findOne(query)
    .populate({
      path: 'personId',
      select: '_id personNumber nationalId name nameEn phone photoFileId',
    })
    .populate({ path: 'driverId', select: '_id driverNumber' })
    .populate({
      path: 'licenseClassId',
      select: '_id code name feePiasters validityYears isInternationalEligible',
    })
    .lean();

  if (!license) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'License not found');
  }

  const includeSensitive = forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  return formatLicenseResponse(license, includeSensitive);
}

export async function listDrivers({ q = '', page = 1, limit = 20, permissionsSet = new Set() }) {
  const filter = {};
  if (q.trim()) {
    const trimmed = q.trim();
    if (/^\d+$/.test(trimmed)) {
      const people = await Person.find({
        $or: [{ nationalId: { $regex: `^${trimmed}` } }, { personNumber: Number(trimmed) }],
      })
        .select('_id')
        .limit(50)
        .lean();
      filter.$or = [
        { driverNumber: Number(trimmed) },
        { personId: { $in: people.map((p) => p._id) } },
      ];
    } else {
      const people = await Person.find({
        searchName: { $regex: trimmed, $options: 'i' },
      })
        .select('_id')
        .limit(50)
        .lean();
      filter.personId = { $in: people.map((p) => p._id) };
    }
  }

  const includeSensitive = permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  const skip = (page - 1) * limit;

  const [drivers, total] = await Promise.all([
    Driver.find(filter)
      .sort({ driverNumber: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'personId',
        select: '_id personNumber nationalId name phone photoFileId',
      })
      .lean(),
    Driver.countDocuments(filter),
  ]);

  const driverIds = drivers.map((d) => d._id);
  const licenseCounts = driverIds.length
    ? await License.aggregate([
        { $match: { driverId: { $in: driverIds } } },
        {
          $group: {
            _id: '$driverId',
            totalLicenses: { $sum: 1 },
            activeLicenses: {
              $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] },
            },
          },
        },
      ])
    : [];
  const countMap = new Map(licenseCounts.map((c) => [String(c._id), c]));

  return {
    items: drivers.map((d) => {
      const p = d.personId && typeof d.personId === 'object' ? d.personId : null;
      const counts = countMap.get(String(d._id)) || { totalLicenses: 0, activeLicenses: 0 };
      return {
        id: String(d._id),
        driverNumber: d.driverNumber,
        personId: p ? String(p._id) : String(d.personId),
        person: p
          ? {
              id: String(p._id),
              personNumber: p.personNumber,
              fullName: buildFullName(p.name),
              nationalId: includeSensitive ? p.nationalId : maskNationalId(p.nationalId),
              phone: includeSensitive ? p.phone : maskPhone(p.phone),
            }
          : null,
        totalLicenses: counts.totalLicenses,
        activeLicenses: counts.activeLicenses,
        createdAt: d.createdAt,
      };
    }),
    total,
  };
}
