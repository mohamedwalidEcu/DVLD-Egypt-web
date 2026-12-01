/**
 * Frozen domain constants shared across backend modules.
 * Using Object.freeze prevents accidental typos without requiring TypeScript enums.
 */

export const CAIRO_TIMEZONE = 'Africa/Cairo';

export const ACCOUNT_TYPES = Object.freeze({
  CITIZEN: 'citizen',
  STAFF: 'staff',
});

export const GENDERS = Object.freeze({
  MALE: 'male',
  FEMALE: 'female',
});

export const LANGUAGES = Object.freeze({
  AR: 'ar',
  EN: 'en',
});

export const THEMES = Object.freeze({
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system',
});

export const IDENTITY_VERIFICATION_STATUS = Object.freeze({
  UNVERIFIED: 'unverified',
  VERIFIED: 'verified',
});

export const REFRESH_COOKIE_NAMES = Object.freeze({
  [ACCOUNT_TYPES.CITIZEN]: 'dvld_rt_c',
  [ACCOUNT_TYPES.STAFF]: 'dvld_rt_s',
});

export const PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
});

export const AUTH_SECURITY = Object.freeze({
  MAX_FAILED_LOGINS: 5,
  LOCKOUT_MINUTES: 15,
  USER_CACHE_TTL_MS: 30_000,
  PASSWORD_RESET_MINUTES: 30,
});

/**
 * Approved Egyptian governorate codes encoded at positions 8-9 of the 14-digit National ID.
 */
export const EGYPTIAN_GOVERNORATES = Object.freeze({
  '01': { ar: 'القاهرة', en: 'Cairo' },
  '02': { ar: 'الإسكندرية', en: 'Alexandria' },
  '03': { ar: 'بورسعيد', en: 'Port Said' },
  '04': { ar: 'السويس', en: 'Suez' },
  '11': { ar: 'دمياط', en: 'Damietta' },
  '12': { ar: 'الدقهلية', en: 'Dakahlia' },
  '13': { ar: 'الشرقية', en: 'Sharqia' },
  '14': { ar: 'القليوبية', en: 'Qalyubia' },
  '15': { ar: 'كفر الشيخ', en: 'Kafr El-Sheikh' },
  '16': { ar: 'الغربية', en: 'Gharbia' },
  '17': { ar: 'المنوفية', en: 'Monufia' },
  '18': { ar: 'البحيرة', en: 'Beheira' },
  '19': { ar: 'الإسماعيلية', en: 'Ismailia' },
  '21': { ar: 'الجيزة', en: 'Giza' },
  '22': { ar: 'بني سويف', en: 'Beni Suef' },
  '23': { ar: 'الفيوم', en: 'Fayoum' },
  '24': { ar: 'المنيا', en: 'Minya' },
  '25': { ar: 'أسيوط', en: 'Assiut' },
  '26': { ar: 'سوهاج', en: 'Sohag' },
  '27': { ar: 'قنا', en: 'Qena' },
  '28': { ar: 'أسوان', en: 'Aswan' },
  '29': { ar: 'الأقصر', en: 'Luxor' },
  '31': { ar: 'البحر الأحمر', en: 'Red Sea' },
  '32': { ar: 'الوادي الجديد', en: 'New Valley' },
  '33': { ar: 'مطروح', en: 'Matrouh' },
  '34': { ar: 'شمال سيناء', en: 'North Sinai' },
  '35': { ar: 'جنوب سيناء', en: 'South Sinai' },
  '88': { ar: 'خارج الجمهورية', en: 'Born Abroad' },
});

/**
 * Canonical RBAC permission catalog defined in backend code.
 * Role documents store arrays of these keys.
 */
export const PERMISSIONS = Object.freeze({
  DASHBOARD_VIEW: 'dashboard.view',

  PEOPLE_VIEW: 'people.view',
  PEOPLE_VIEW_SENSITIVE: 'people.view_sensitive',
  PEOPLE_CREATE: 'people.create',
  PEOPLE_UPDATE: 'people.update',
  PEOPLE_UPDATE_IDENTITY: 'people.update_identity',
  PEOPLE_ARCHIVE: 'people.archive',

  USERS_VIEW: 'users.view',
  USERS_MANAGE: 'users.manage',
  ROLES_MANAGE: 'roles.manage',

  APPLICATIONS_VIEW: 'applications.view',
  APPLICATIONS_CREATE: 'applications.create',
  APPLICATIONS_UPDATE: 'applications.update',
  APPLICATIONS_REVIEW: 'applications.review',
  APPLICATIONS_CANCEL: 'applications.cancel',

  DOCUMENTS_REVIEW: 'documents.review',

  PAYMENTS_VIEW: 'payments.view',
  PAYMENTS_COLLECT_CASH: 'payments.collect_cash',
  PAYMENTS_REFUND: 'payments.refund',

  SLOTS_MANAGE: 'slots.manage',
  APPOINTMENTS_VIEW: 'appointments.view',
  APPOINTMENTS_MANAGE: 'appointments.manage',

  TESTS_RECORD: 'tests.record',
  TESTS_CORRECT: 'tests.correct',

  DRIVERS_VIEW: 'drivers.view',
  LICENSES_VIEW: 'licenses.view',
  LICENSES_ISSUE: 'licenses.issue',
  LICENSES_RENEW: 'licenses.renew',
  LICENSES_REPLACE: 'licenses.replace',
  LICENSES_DEACTIVATE: 'licenses.deactivate',

  INTERNATIONAL_LICENSES_VIEW: 'international_licenses.view',
  INTERNATIONAL_LICENSES_ISSUE: 'international_licenses.issue',

  DETENTIONS_VIEW: 'detentions.view',
  DETENTIONS_CREATE: 'detentions.create',
  DETENTIONS_RELEASE: 'detentions.release',

  LICENSE_CLASSES_UPDATE: 'license_classes.update',
  TEST_TYPES_UPDATE: 'test_types.update',
  APPLICATION_TYPES_UPDATE: 'application_types.update',
  SETTINGS_MANAGE: 'settings.manage',

  NEWS_MANAGE: 'news.manage',
  NEWS_PUBLISH: 'news.publish',

  AUDIT_VIEW: 'audit.view',
});

export const ALL_PERMISSION_KEYS = Object.freeze(Object.values(PERMISSIONS));

export const APPLICATION_TYPE_CODES = Object.freeze({
  NEW_LOCAL_LICENSE: 'NEW_LOCAL_LICENSE',
  RETAKE_TEST: 'RETAKE_TEST',
  RENEW_LICENSE: 'RENEW_LICENSE',
  REPLACE_LOST_LICENSE: 'REPLACE_LOST_LICENSE',
  REPLACE_DAMAGED_LICENSE: 'REPLACE_DAMAGED_LICENSE',
  RELEASE_DETAINED_LICENSE: 'RELEASE_DETAINED_LICENSE',
  NEW_INTERNATIONAL_LICENSE: 'NEW_INTERNATIONAL_LICENSE',
});

export const TEST_TYPE_CODES = Object.freeze({
  VISION: 'VISION',
  WRITTEN: 'WRITTEN',
  PRACTICAL: 'PRACTICAL',
});

export const DOCUMENT_TYPES = Object.freeze({
  NATIONAL_ID_COPY: 'national_id_copy',
  TRAINING_CERTIFICATE: 'training_certificate',
  MEDICAL_REPORT: 'medical_report',
  DAMAGED_LICENSE_PHOTO: 'damaged_license_photo',
  POLICE_REPORT: 'police_report',
});

export const DOCUMENT_STATUSES = Object.freeze({
  PENDING_REVIEW: 'pending_review',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
});

export const FILE_PURPOSES = Object.freeze({
  PERSON_PHOTO: 'person_photo',
  DOCUMENT: 'document',
  NEWS_COVER: 'news_cover',
});

export const FILE_LIMITS = Object.freeze({
  PHOTO_MAX_BYTES: 2 * 1024 * 1024,
  DOCUMENT_MAX_BYTES: 5 * 1024 * 1024,
  NEWS_COVER_MAX_BYTES: 3 * 1024 * 1024,
});

export const APPLICATION_STATUS = Object.freeze({
  PENDING_PAYMENT: 'pending_payment',
  SUBMITTED: 'submitted',
  IN_PROGRESS: 'in_progress',
  READY_FOR_ISSUANCE: 'ready_for_issuance',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  REJECTED: 'rejected',
});

export const FINAL_APPLICATION_STATUSES = Object.freeze([
  APPLICATION_STATUS.COMPLETED,
  APPLICATION_STATUS.CANCELLED,
  APPLICATION_STATUS.REJECTED,
]);

export const APPLICATION_CHANNELS = Object.freeze({
  PORTAL: 'portal',
  COUNTER: 'counter',
});

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
  REFUNDED: 'refunded',
});

export const PAYMENT_METHODS = Object.freeze({
  CASH: 'cash',
  ONLINE: 'online',
});

export const PAYMENT_PROVIDERS = Object.freeze({
  COUNTER: 'counter',
  SIMULATED: 'simulated',
  PAYMOB: 'paymob',
  FAWRY: 'fawry',
});

export const PAYMENT_PURPOSES = Object.freeze({
  APPLICATION_FEE: 'application_fee',
  TEST_FEE: 'test_fee',
  LICENSE_FEE: 'license_fee',
  DETENTION_FINE: 'detention_fine',
});

export const APPOINTMENT_STATUS = Object.freeze({
  PENDING_PAYMENT: 'pending_payment',
  SCHEDULED: 'scheduled',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
  NO_SHOW: 'no_show',
});

export const OPEN_APPOINTMENT_STATUSES = Object.freeze([
  APPOINTMENT_STATUS.PENDING_PAYMENT,
  APPOINTMENT_STATUS.SCHEDULED,
]);

export const TEST_RESULTS = Object.freeze({
  PASS: 'pass',
  FAIL: 'fail',
});

export const LICENSE_ISSUE_REASONS = Object.freeze({
  FIRST_TIME: 'first_time',
  RENEWAL: 'renewal',
  LOST_REPLACEMENT: 'lost_replacement',
  DAMAGED_REPLACEMENT: 'damaged_replacement',
});


