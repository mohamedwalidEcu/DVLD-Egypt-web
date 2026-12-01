import {
  APPLICATION_CHANNELS,
  APPLICATION_TYPE_CODES,
} from '../../config/constants.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { getCairoDateString } from '../../shared/utils/cairoClock.js';
import { DetainedLicense } from '../licensing/detainedLicense.model.js';
import { InternationalLicense } from '../licensing/internationalLicense.model.js';
import { License } from '../licensing/license.model.js';
import { ApplicationType } from '../reference/applicationType.model.js';
import { LicenseClass } from '../reference/licenseClass.model.js';
import { Setting } from '../reference/setting.model.js';
import { Application } from './application.model.js';

/**
 * Computes exact age in full years relative to Africa/Cairo today's calendar date.
 */
export function calculateAgeInCairo(dateOfBirth, referenceDate = new Date()) {
  const todayStr = getCairoDateString(referenceDate);
  const [todayY, todayM, todayD] = todayStr.split('-').map(Number);

  const dob = new Date(dateOfBirth);
  const dobY = dob.getUTCFullYear();
  const dobM = dob.getUTCMonth() + 1;
  const dobD = dob.getUTCDate();

  let age = todayY - dobY;
  if (todayM < dobM || (todayM === dobM && todayD < dobD)) {
    age -= 1;
  }
  return age;
}

export function hasLatinProfileName(person) {
  if (!person) return false;
  if (person.nameEn?.first?.trim() && person.nameEn?.last?.trim()) {
    return true;
  }
  return /[A-Za-z]/.test(person.name?.first || '') && /[A-Za-z]/.test(person.name?.last || '');
}

/**
 * Builds the uniqueness guard key for open applications (Approved D-08).
 */
export function buildActiveApplicationKey({
  type,
  applicantPersonId,
  licenseClassId,
  sourceLicenseId,
  originalApplicationId,
  testTypeId,
  detentionId,
}) {
  switch (type) {
    case APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE:
      return `NLL:${applicantPersonId}:${licenseClassId}`;
    case APPLICATION_TYPE_CODES.RETAKE_TEST:
      return `RT:${originalApplicationId}:${testTypeId}`;
    case APPLICATION_TYPE_CODES.RENEW_LICENSE:
    case APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE:
    case APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE:
      return `LIC:${sourceLicenseId}`;
    case APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE:
      return `REL:${detentionId}`;
    case APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE:
      return `NIL:${applicantPersonId}`;
    default:
      return `${type}:${applicantPersonId}`;
  }
}

/**
 * Evaluates full eligibility for submitting an application across Services 1 and 3-7.
 */
export async function checkApplicationEligibility(
  {
    person,
    type,
    licenseClassId = null,
    sourceLicenseId = null,
    detentionId = null,
    channel = APPLICATION_CHANNELS.PORTAL,
  },
  session = null
) {
  if (!person || person.isArchived) {
    return {
      eligible: false,
      reasons: [{ code: ERROR_CODES.PERSON_ARCHIVED }],
      estimatedFees: null,
      applicationType: null,
      licenseClass: null,
      sourceLicense: null,
      detention: null,
      willSupersedeActiveInternational: false,
    };
  }

  const appType = await ApplicationType.findOne({ code: type }).session(session).lean();
  if (!appType) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, `Unknown application type: ${type}`);
  }

  const reasons = [];

  if (channel === APPLICATION_CHANNELS.PORTAL && !appType.isOnlineEnabled) {
    reasons.push({ code: ERROR_CODES.SERVICE_ONLINE_DISABLED });
  }

  let licenseClass = null;
  let sourceLicense = null;
  let detention = null;
  let willSupersedeActiveInternational = false;
  let fineFeesPiasters = 0;

  if (type === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE) {
    if (!licenseClassId) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'licenseClassId is required for NEW_LOCAL_LICENSE'
      );
    }

    licenseClass = await LicenseClass.findById(licenseClassId).session(session).lean();
    if (!licenseClass) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'License class not found');
    }

    const applicantAge = calculateAgeInCairo(person.dateOfBirth);
    if (applicantAge < licenseClass.minimumAge) {
      reasons.push({
        code: ERROR_CODES.AGE_BELOW_MINIMUM,
        meta: { applicantAge, minimumAge: licenseClass.minimumAge },
      });
    }

    const heldBefore = await License.findOne({
      personId: person._id,
      licenseClassId: licenseClass._id,
    })
      .session(session)
      .lean();
    if (heldBefore) {
      reasons.push({ code: ERROR_CODES.LICENSE_CLASS_ALREADY_HELD });
    }

    const activeKey = buildActiveApplicationKey({
      type,
      applicantPersonId: String(person._id),
      licenseClassId: String(licenseClass._id),
    });
    const openSameClass = await Application.findOne({ activeKey }).session(session).lean();
    if (openSameClass) {
      reasons.push({
        code: ERROR_CODES.DUPLICATE_OPEN_APPLICATION,
        meta: { existingApplicationNumber: openSameClass.applicationNumber },
      });
    }
  } else if (
    [
      APPLICATION_TYPE_CODES.RENEW_LICENSE,
      APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE,
      APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE,
      APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE,
    ].includes(type)
  ) {
    if (sourceLicenseId) {
      sourceLicense = await License.findOne({
        _id: sourceLicenseId,
        personId: person._id,
      })
        .populate('licenseClassId')
        .session(session)
        .lean();
      if (!sourceLicense) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Source license not found');
      }
    } else if (type === APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE) {
      const class3 = await LicenseClass.findOne({ isInternationalEligible: true })
        .session(session)
        .lean();
      if (class3) {
        sourceLicense = await License.findOne({
          personId: person._id,
          licenseClassId: class3._id,
          isActive: true,
        })
          .populate('licenseClassId')
          .session(session)
          .lean();
      }
      if (!sourceLicense) {
        reasons.push({ code: ERROR_CODES.NOT_ELIGIBLE });
      }
    } else {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        `sourceLicenseId is required for ${type}`
      );
    }

    if (sourceLicense) {
      licenseClass =
        sourceLicense.licenseClassId && typeof sourceLicense.licenseClassId === 'object'
          ? sourceLicense.licenseClassId
          : await LicenseClass.findById(sourceLicense.licenseClassId).session(session).lean();

      if (!sourceLicense.isActive) {
        reasons.push({ code: ERROR_CODES.NOT_ELIGIBLE });
      }
      if (sourceLicense.isDetained) {
        reasons.push({ code: ERROR_CODES.LICENSE_DETAINED });
      }

      const nowMs = Date.now();
      const expiryMs = new Date(sourceLicense.expirationDate).getTime();

      if (type === APPLICATION_TYPE_CODES.RENEW_LICENSE) {
        const earlySetting = await Setting.findOne({ key: 'renewal.earlyWindowDays' })
          .session(session)
          .lean();
        const earlyWindowDays = Number(earlySetting?.value ?? 30);
        const windowOpensAtMs = expiryMs - earlyWindowDays * 24 * 60 * 60 * 1000;
        if (nowMs < windowOpensAtMs) {
          reasons.push({
            code: ERROR_CODES.LICENSE_NOT_EXPIRED,
            meta: {
              expirationDate: sourceLicense.expirationDate,
              windowOpensAt: new Date(windowOpensAtMs).toISOString(),
            },
          });
        }
      } else if (
        type === APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE ||
        type === APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE
      ) {
        if (expiryMs < nowMs) {
          reasons.push({ code: ERROR_CODES.LICENSE_EXPIRED });
        }
      } else if (type === APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE) {
        if (!licenseClass?.isInternationalEligible) {
          reasons.push({ code: ERROR_CODES.NOT_ELIGIBLE });
        }
        if (expiryMs < nowMs) {
          reasons.push({ code: ERROR_CODES.LICENSE_EXPIRED });
        }
        if (!hasLatinProfileName(person)) {
          reasons.push({ code: ERROR_CODES.LATIN_NAME_REQUIRED });
        }
        const activeIntl = await InternationalLicense.exists({
          personId: person._id,
          isActive: true,
        }).session(session);
        willSupersedeActiveInternational = Boolean(activeIntl);
      }

      const activeKey = buildActiveApplicationKey({
        type,
        applicantPersonId: String(person._id),
        sourceLicenseId: String(sourceLicense._id),
      });
      const openSameService = await Application.findOne({ activeKey }).session(session).lean();
      if (openSameService) {
        reasons.push({
          code: ERROR_CODES.DUPLICATE_OPEN_APPLICATION,
          meta: { existingApplicationNumber: openSameService.applicationNumber },
        });
      }
    }
  } else if (type === APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE) {
    if (detentionId) {
      detention = await DetainedLicense.findOne({
        _id: detentionId,
        personId: person._id,
      })
        .session(session)
        .lean();
    } else if (sourceLicenseId) {
      detention = await DetainedLicense.findOne({
        licenseId: sourceLicenseId,
        personId: person._id,
        isReleased: false,
      })
        .session(session)
        .lean();
    } else {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'detentionId or sourceLicenseId is required for RELEASE_DETAINED_LICENSE'
      );
    }

    if (!detention || detention.isReleased) {
      reasons.push({ code: ERROR_CODES.NOT_ELIGIBLE });
    } else {
      fineFeesPiasters = detention.fineFeesPiasters;
      const activeKey = buildActiveApplicationKey({
        type,
        detentionId: String(detention._id),
      });
      const openRelease = await Application.findOne({ activeKey }).session(session).lean();
      if (openRelease) {
        reasons.push({
          code: ERROR_CODES.DUPLICATE_OPEN_APPLICATION,
          meta: { existingApplicationNumber: openRelease.applicationNumber },
        });
      }
    }
  }

  const classFeeAtIssuance =
    type === APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE ||
    type === APPLICATION_TYPE_CODES.RENEW_LICENSE
      ? licenseClass?.feePiasters || 0
      : 0;

  return {
    eligible: reasons.length === 0,
    reasons,
    applicationType: appType,
    licenseClass,
    sourceLicense,
    detention,
    willSupersedeActiveInternational,
    estimatedFees: {
      applicationFeePiasters: appType.feePiasters,
      classFeePiasters: classFeeAtIssuance,
      fineFeesPiasters,
      totalDueAtSubmissionPiasters: appType.feePiasters + fineFeesPiasters,
      currency: 'EGP',
    },
  };
}
