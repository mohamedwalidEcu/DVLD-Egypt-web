import { ACCOUNT_TYPES, ALL_PERMISSION_KEYS, PERMISSIONS } from '../config/constants.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { hashPassword } from '../modules/auth/password.utils.js';
import { createPerson } from '../modules/people/people.service.js';
import { Person } from '../modules/people/person.model.js';
import { Role } from '../modules/roles/role.model.js';
import { User } from '../modules/users/user.model.js';
import { normalizeEgyptianMobile } from '../shared/validators/egyptianPhone.js';
import { parseEgyptianNationalId } from '../shared/validators/egyptianNationalId.js';

export const DEFAULT_ROLE_DEFINITIONS = [
  {
    code: 'system_admin',
    name: { ar: 'مدير النظام', en: 'System Administrator' },
    description: {
      ar: 'صلاحيات كاملة لإدارة النظام والمستخدمين والإعدادات',
      en: 'Full administrative access across users, roles, settings, and audit logs',
    },
    permissions: [...ALL_PERMISSION_KEYS],
    isSystem: true,
  },
  {
    code: 'branch_manager',
    name: { ar: 'مدير الوحدة', en: 'Branch Manager' },
    description: {
      ar: 'الإشراف التشغيلي، إدارة الفترات، التصحيحات، الاسترداد، وسجل النشاط',
      en: 'Operational supervision, test slots, test corrections, refunds, and audit logs',
    },
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PEOPLE_VIEW,
      PERMISSIONS.PEOPLE_VIEW_SENSITIVE,
      PERMISSIONS.PEOPLE_CREATE,
      PERMISSIONS.PEOPLE_UPDATE,
      PERMISSIONS.PEOPLE_UPDATE_IDENTITY,
      PERMISSIONS.PEOPLE_ARCHIVE,
      PERMISSIONS.APPLICATIONS_VIEW,
      PERMISSIONS.APPLICATIONS_CREATE,
      PERMISSIONS.APPLICATIONS_UPDATE,
      PERMISSIONS.APPLICATIONS_REVIEW,
      PERMISSIONS.APPLICATIONS_CANCEL,
      PERMISSIONS.DOCUMENTS_REVIEW,
      PERMISSIONS.PAYMENTS_VIEW,
      PERMISSIONS.PAYMENTS_COLLECT_CASH,
      PERMISSIONS.PAYMENTS_REFUND,
      PERMISSIONS.SLOTS_MANAGE,
      PERMISSIONS.APPOINTMENTS_VIEW,
      PERMISSIONS.APPOINTMENTS_MANAGE,
      PERMISSIONS.TESTS_RECORD,
      PERMISSIONS.TESTS_CORRECT,
      PERMISSIONS.DRIVERS_VIEW,
      PERMISSIONS.LICENSES_VIEW,
      PERMISSIONS.LICENSES_ISSUE,
      PERMISSIONS.LICENSES_RENEW,
      PERMISSIONS.LICENSES_REPLACE,
      PERMISSIONS.LICENSES_DEACTIVATE,
      PERMISSIONS.INTERNATIONAL_LICENSES_VIEW,
      PERMISSIONS.INTERNATIONAL_LICENSES_ISSUE,
      PERMISSIONS.DETENTIONS_VIEW,
      PERMISSIONS.DETENTIONS_CREATE,
      PERMISSIONS.DETENTIONS_RELEASE,
      PERMISSIONS.NEWS_PUBLISH,
      PERMISSIONS.AUDIT_VIEW,
    ],
    isSystem: true,
  },
  {
    code: 'licensing_officer',
    name: { ar: 'موظف الترخيص', en: 'Licensing Officer' },
    description: {
      ar: 'مراجعة الطلبات، التحقق من الهوية، إصدار وتجديد واستبدال الرخص وفك الحجز',
      en: 'Review applications, verify identities, issue/renew/replace licenses, and release detentions',
    },
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PEOPLE_VIEW,
      PERMISSIONS.PEOPLE_VIEW_SENSITIVE,
      PERMISSIONS.PEOPLE_CREATE,
      PERMISSIONS.PEOPLE_UPDATE,
      PERMISSIONS.PEOPLE_UPDATE_IDENTITY,
      PERMISSIONS.APPLICATIONS_VIEW,
      PERMISSIONS.APPLICATIONS_CREATE,
      PERMISSIONS.APPLICATIONS_REVIEW,
      PERMISSIONS.APPLICATIONS_CANCEL,
      PERMISSIONS.DOCUMENTS_REVIEW,
      PERMISSIONS.PAYMENTS_VIEW,
      PERMISSIONS.PAYMENTS_COLLECT_CASH,
      PERMISSIONS.APPOINTMENTS_VIEW,
      PERMISSIONS.APPOINTMENTS_MANAGE,
      PERMISSIONS.DRIVERS_VIEW,
      PERMISSIONS.LICENSES_VIEW,
      PERMISSIONS.LICENSES_ISSUE,
      PERMISSIONS.LICENSES_RENEW,
      PERMISSIONS.LICENSES_REPLACE,
      PERMISSIONS.INTERNATIONAL_LICENSES_VIEW,
      PERMISSIONS.INTERNATIONAL_LICENSES_ISSUE,
      PERMISSIONS.DETENTIONS_VIEW,
      PERMISSIONS.DETENTIONS_RELEASE,
    ],
    isSystem: true,
  },
  {
    code: 'counter_clerk',
    name: { ar: 'موظف الشباك', en: 'Counter Clerk' },
    description: {
      ar: 'استقبال الطلبات، تسجيل الأشخاص، تحصيل الرسوم النقدية، وحجز المواعيد',
      en: 'Walk-in intake, person registration, cash collection, and test appointment booking',
    },
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PEOPLE_VIEW,
      PERMISSIONS.PEOPLE_VIEW_SENSITIVE,
      PERMISSIONS.PEOPLE_CREATE,
      PERMISSIONS.PEOPLE_UPDATE,
      PERMISSIONS.APPLICATIONS_VIEW,
      PERMISSIONS.APPLICATIONS_CREATE,
      PERMISSIONS.APPLICATIONS_CANCEL,
      PERMISSIONS.DOCUMENTS_REVIEW,
      PERMISSIONS.PAYMENTS_VIEW,
      PERMISSIONS.PAYMENTS_COLLECT_CASH,
      PERMISSIONS.APPOINTMENTS_VIEW,
      PERMISSIONS.APPOINTMENTS_MANAGE,
      PERMISSIONS.DRIVERS_VIEW,
      PERMISSIONS.LICENSES_VIEW,
      PERMISSIONS.INTERNATIONAL_LICENSES_VIEW,
      PERMISSIONS.DETENTIONS_VIEW,
    ],
    isSystem: true,
  },
  {
    code: 'examiner',
    name: { ar: 'ممتحن', en: 'Examiner' },
    description: {
      ar: 'عرض مواعيد الاختبارات اليومية وتسجيل نتائج فحص النظر والنظري والعملي',
      en: 'View daily scheduled test appointments and record Vision, Written, and Practical results',
    },
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PEOPLE_VIEW,
      PERMISSIONS.APPLICATIONS_VIEW,
      PERMISSIONS.APPOINTMENTS_VIEW,
      PERMISSIONS.TESTS_RECORD,
      PERMISSIONS.DRIVERS_VIEW,
      PERMISSIONS.LICENSES_VIEW,
    ],
    isSystem: true,
  },
  {
    code: 'traffic_officer',
    name: { ar: 'ضابط مرور', en: 'Traffic Officer' },
    description: {
      ar: 'الاستعلام عن الرخص وتسجيل قرارات حجز الرخص والغرامات',
      en: 'Inquire driver licenses and record license detentions and fines',
    },
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PEOPLE_VIEW,
      PERMISSIONS.APPLICATIONS_VIEW,
      PERMISSIONS.DRIVERS_VIEW,
      PERMISSIONS.LICENSES_VIEW,
      PERMISSIONS.INTERNATIONAL_LICENSES_VIEW,
      PERMISSIONS.DETENTIONS_VIEW,
      PERMISSIONS.DETENTIONS_CREATE,
    ],
    isSystem: true,
  },
  {
    code: 'content_editor',
    name: { ar: 'محرر الأخبار', en: 'Content Editor' },
    description: {
      ar: 'إنشاء وتحرير ونشر وإلغاء نشر أخبار الصفحة الرئيسية',
      en: 'Create, edit, publish, and unpublish homepage news articles',
    },
    permissions: [PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_PUBLISH],
    isSystem: true,
  },
];

export async function seedRoles() {
  if ((await Role.countDocuments()) >= DEFAULT_ROLE_DEFINITIONS.length) {
    return;
  }
  await Role.bulkWrite(
    DEFAULT_ROLE_DEFINITIONS.map((def) => ({
      updateOne: {
        filter: { code: def.code },
        update: {
          $setOnInsert: {
            code: def.code,
            name: def.name,
            description: def.description,
            permissions: def.permissions,
            isSystem: def.isSystem,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false }
  );
}

export async function seedInitialAdmin() {
  const staffCount = await User.countDocuments({ accountType: ACCOUNT_TYPES.STAFF });
  if (staffCount > 0) {
    return;
  }

  const adminRole = await Role.findOne({ code: 'system_admin' }).lean();
  if (!adminRole) {
    throw new Error('system_admin role must be seeded before creating initial admin');
  }

  const rawNid = env.SEED_ADMIN_NATIONAL_ID || '29001010100011';
  const parsedNid = parseEgyptianNationalId(rawNid);
  if (!parsedNid.valid) {
    throw new Error(`Invalid SEED_ADMIN_NATIONAL_ID: ${parsedNid.reasonCode}`);
  }

  const phoneParsed = normalizeEgyptianMobile(env.SEED_ADMIN_PHONE || '01000000001');
  const username = (env.SEED_ADMIN_USERNAME || 'admin').toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD || 'AdminChangeMe123!';
  const email = (env.SEED_ADMIN_EMAIL || 'admin@dvld.gov.eg').toLowerCase();

  let person = await Person.findOne({ nationalId: parsedNid.normalized });
  if (!person) {
    try {
      person = await createPerson({
        nationalId: parsedNid.normalized,
        name: { first: 'مدير', second: 'النظام', third: 'الرئيسي', last: 'للإدارة' },
        nameEn: { first: 'System', second: 'Root', third: 'Admin', last: 'Account' },
        dateOfBirth: parsedNid.dateOfBirth,
        gender: parsedNid.gender,
        address: {
          governorateCode: parsedNid.governorateCode,
          city: 'القاهرة',
          line: 'مقر إدارة ترخيص السواقين والمركبات',
        },
        phone: phoneParsed.e164,
        email,
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
      person = await Person.findOne({ nationalId: parsedNid.normalized });
    }
  }

  const passwordHash = await hashPassword(password);
  try {
    await User.create({
      personId: person._id,
      accountType: ACCOUNT_TYPES.STAFF,
      username,
      email,
      passwordHash,
      roles: [adminRole._id],
      isActive: true,
      security: {
        tokenVersion: 1,
        mustChangePassword: true,
      },
    });
    logger.info({ username }, 'Seeded initial system_admin staff account');
  } catch (err) {
    if (err?.code !== 11000) {
      throw err;
    }
  }
}
