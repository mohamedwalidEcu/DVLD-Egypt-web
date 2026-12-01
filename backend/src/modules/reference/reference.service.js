import { z } from 'zod';
import { TEST_TYPE_CODES } from '../../config/constants.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { recordActivity } from '../audit/audit.service.js';
import { ApplicationType } from './applicationType.model.js';
import { LicenseClass } from './licenseClass.model.js';
import { Setting } from './setting.model.js';
import { TestType } from './testType.model.js';

const SETTING_VALUE_SCHEMAS = {
  'internationalLicense.validityYears': z.number().int().min(1).max(5),
  'renewal.earlyWindowDays': z.number().int().min(0).max(180),
  'booking.holdMinutes': z.number().int().min(5).max(120),
  'booking.minLeadHours': z.number().int().min(0).max(168),
  'booking.maxDaysAhead': z.number().int().min(1).max(365),
  'booking.rescheduleCutoffHours': z.number().int().min(0).max(168),
  'booking.citizenSelfBookingTestTypes': z.array(
    z.enum([TEST_TYPE_CODES.VISION, TEST_TYPE_CODES.WRITTEN, TEST_TYPE_CODES.PRACTICAL])
  ),
  'applications.unpaidExpiryDays': z.number().int().min(1).max(90),
  'payments.onlineEnabled': z.boolean(),
};

export async function listLicenseClasses() {
  const items = await LicenseClass.find().sort({ displayOrder: 1 }).lean();
  return items.map((c) => ({
    id: String(c._id),
    code: c.code,
    name: c.name,
    description: c.description,
    minimumAge: c.minimumAge,
    validityYears: c.validityYears,
    feePiasters: c.feePiasters,
    isInternationalEligible: Boolean(c.isInternationalEligible),
  }));
}

export async function updateLicenseClass(id, input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const doc = await LicenseClass.findById(id).session(session);
    if (!doc) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'License class not found');
    }

    const before = {
      minimumAge: doc.minimumAge,
      validityYears: doc.validityYears,
      feePiasters: doc.feePiasters,
    };

    if (input.minimumAge !== undefined) doc.minimumAge = input.minimumAge;
    if (input.validityYears !== undefined) doc.validityYears = input.validityYears;
    if (input.feePiasters !== undefined) doc.feePiasters = input.feePiasters;
    doc.updatedBy = actorUserId;

    await doc.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'license_class.updated',
        entityType: 'LicenseClass',
        entityId: doc._id,
        summary: {
          ar: `تحديث إعدادات فئة الرخصة (${doc.code})`,
          en: `Updated License Class #${doc.code}`,
        },
        changes: {
          before,
          after: {
            minimumAge: doc.minimumAge,
            validityYears: doc.validityYears,
            feePiasters: doc.feePiasters,
          },
        },
        meta: auditMeta,
      },
      session
    );

    return {
      id: String(doc._id),
      code: doc.code,
      name: doc.name,
      description: doc.description,
      minimumAge: doc.minimumAge,
      validityYears: doc.validityYears,
      feePiasters: doc.feePiasters,
      isInternationalEligible: Boolean(doc.isInternationalEligible),
    };
  });
}

export async function listTestTypes() {
  const items = await TestType.find().sort({ sequence: 1 }).lean();
  return items.map((t) => ({
    id: String(t._id),
    code: t.code,
    sequence: t.sequence,
    title: t.title,
    description: t.description,
    feePiasters: t.feePiasters,
    requiresScore: Boolean(t.requiresScore),
    passingScore: t.passingScore,
  }));
}

export async function updateTestType(id, input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const doc = await TestType.findById(id).session(session);
    if (!doc) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Test type not found');
    }

    const before = { feePiasters: doc.feePiasters, passingScore: doc.passingScore };

    if (input.feePiasters !== undefined) doc.feePiasters = input.feePiasters;
    if (input.passingScore !== undefined && doc.requiresScore) {
      doc.passingScore = input.passingScore;
    }
    doc.updatedBy = actorUserId;
    await doc.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'test_type.updated',
        entityType: 'TestType',
        entityId: doc._id,
        summary: {
          ar: `تحديث رسوم/إعدادات الاختبار (${doc.code})`,
          en: `Updated Test Type (${doc.code})`,
        },
        changes: {
          before,
          after: { feePiasters: doc.feePiasters, passingScore: doc.passingScore },
        },
        meta: auditMeta,
      },
      session
    );

    return {
      id: String(doc._id),
      code: doc.code,
      sequence: doc.sequence,
      title: doc.title,
      description: doc.description,
      feePiasters: doc.feePiasters,
      requiresScore: Boolean(doc.requiresScore),
      passingScore: doc.passingScore,
    };
  });
}

export async function listApplicationTypes() {
  const items = await ApplicationType.find().sort({ displayOrder: 1 }).lean();
  return items.map((a) => ({
    id: String(a._id),
    code: a.code,
    title: a.title,
    description: a.description,
    feePiasters: a.feePiasters,
    isOnlineEnabled: Boolean(a.isOnlineEnabled),
    requiredDocuments: a.requiredDocuments || [],
  }));
}

export async function updateApplicationType(id, input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const doc = await ApplicationType.findById(id).session(session);
    if (!doc) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Application type not found');
    }

    const before = {
      feePiasters: doc.feePiasters,
      isOnlineEnabled: doc.isOnlineEnabled,
    };

    if (input.feePiasters !== undefined) doc.feePiasters = input.feePiasters;
    if (input.isOnlineEnabled !== undefined) doc.isOnlineEnabled = input.isOnlineEnabled;
    doc.updatedBy = actorUserId;
    await doc.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'application_type.updated',
        entityType: 'ApplicationType',
        entityId: doc._id,
        summary: {
          ar: `تحديث رسوم نوع الطلب (${doc.code})`,
          en: `Updated Application Type (${doc.code})`,
        },
        changes: {
          before,
          after: { feePiasters: doc.feePiasters, isOnlineEnabled: doc.isOnlineEnabled },
        },
        meta: auditMeta,
      },
      session
    );

    return {
      id: String(doc._id),
      code: doc.code,
      title: doc.title,
      description: doc.description,
      feePiasters: doc.feePiasters,
      isOnlineEnabled: Boolean(doc.isOnlineEnabled),
      requiredDocuments: doc.requiredDocuments || [],
    };
  });
}

export async function listSettings() {
  const items = await Setting.find().sort({ key: 1 }).lean();
  return items.map((s) => ({
    key: s.key,
    value: s.value,
    description: s.description,
    updatedAt: s.updatedAt,
  }));
}

export async function updateSetting(key, value, actorUserId, auditMeta) {
  const validator = SETTING_VALUE_SCHEMAS[key];
  if (!validator) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Unknown setting key');
  }

  const parsed = validator.safeParse(value);
  if (!parsed.success) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Invalid setting value',
      parsed.error.issues.map((i) => ({ field: 'value', code: i.message }))
    );
  }

  return withTransaction(async (session) => {
    const doc = await Setting.findOne({ key }).session(session);
    if (!doc) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Setting not found');
    }

    const before = { value: doc.value };
    doc.value = parsed.data;
    doc.updatedBy = actorUserId;
    await doc.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'setting.updated',
        entityType: 'Setting',
        entityId: doc._id,
        summary: {
          ar: `تحديث إعداد النظام (${key})`,
          en: `Updated system setting (${key})`,
        },
        changes: { before, after: { value: doc.value } },
        meta: auditMeta,
      },
      session
    );

    return {
      key: doc.key,
      value: doc.value,
      description: doc.description,
      updatedAt: doc.updatedAt,
    };
  });
}
