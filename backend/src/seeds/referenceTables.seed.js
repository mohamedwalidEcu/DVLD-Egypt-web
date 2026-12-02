import {
  APPLICATION_TYPE_CODES,
  DOCUMENT_TYPES,
  TEST_TYPE_CODES,
} from '../config/constants.js';
import { ApplicationType } from '../modules/reference/applicationType.model.js';
import { LicenseClass } from '../modules/reference/licenseClass.model.js';
import { Setting } from '../modules/reference/setting.model.js';
import { TestType } from '../modules/reference/testType.model.js';

/**
 * Approved ×50 EGP development & demonstration seed values (D-01 / D-02 / D-03).
 * These are demo values only — not official Egyptian government tariffs — and
 * remain 100% configurable via the Admin Dashboard.
 */
const LICENSE_CLASSES_SEED = [
  {
    code: 1,
    name: { ar: 'الفئة الأولى — دراجة نارية صغيرة', en: 'Class 1 — Small Motorcycle' },
    description: {
      ar: 'تتيح قيادة الدراجات النارية ذات السعة الصغيرة والقوة المحدودة.',
      en: 'Permits driving small-displacement, limited-power motorcycles.',
    },
    minimumAge: 18,
    validityYears: 5,
    feePiasters: 75000, // 750 EGP
    isInternationalEligible: false,
    displayOrder: 1,
  },
  {
    code: 2,
    name: { ar: 'الفئة الثانية — دراجة نارية ثقيلة', en: 'Class 2 — Heavy Motorcycle' },
    description: {
      ar: 'تتيح قيادة الدراجات النارية الكبيرة والقوية.',
      en: 'Permits driving large, high-power motorcycles.',
    },
    minimumAge: 21,
    validityYears: 5,
    feePiasters: 150000, // 1,500 EGP
    isInternationalEligible: false,
    displayOrder: 2,
  },
  {
    code: 3,
    name: {
      ar: 'الفئة الثالثة — رخصة القيادة العادية (سيارة)',
      en: 'Class 3 — Ordinary Driving License (Car)',
    },
    description: {
      ar: 'تتيح قيادة المركبات الخفيفة والسيارات الشخصية، ومؤهلة لاستخراج الرخصة الدولية.',
      en: 'Permits driving light vehicles and personal cars; eligible for International License.',
    },
    minimumAge: 18,
    validityYears: 10,
    feePiasters: 100000, // 1,000 EGP
    isInternationalEligible: true,
    displayOrder: 3,
  },
  {
    code: 4,
    name: {
      ar: 'الفئة الرابعة — رخصة القيادة التجارية (تاكسي / ليموزين)',
      en: 'Class 4 — Commercial (Taxi / Limousine)',
    },
    description: {
      ar: 'تتيح قيادة سيارات الأجرة والليموزين والمركبات التجارية الخفيفة.',
      en: 'Permits driving taxis, limousines, and light commercial passenger vehicles.',
    },
    minimumAge: 21,
    validityYears: 10,
    feePiasters: 1000000, // 10,000 EGP
    isInternationalEligible: false,
    displayOrder: 4,
  },
  {
    code: 5,
    name: { ar: 'الفئة الخامسة — المركبات الزراعية', en: 'Class 5 — Agricultural Vehicles' },
    description: {
      ar: 'تتيح قيادة الجرارات وآليات الحراثة والمركبات الزراعية.',
      en: 'Permits operating agricultural tractors and farming machinery.',
    },
    minimumAge: 21,
    validityYears: 10,
    feePiasters: 250000, // 2,500 EGP
    isInternationalEligible: false,
    displayOrder: 5,
  },
  {
    code: 6,
    name: {
      ar: 'الفئة السادسة — الحافلات الصغيرة والمتوسطة',
      en: 'Class 6 — Small & Medium Buses',
    },
    description: {
      ar: 'تتيح قيادة الحافلات الصغيرة والمتوسطة لنقل الركاب.',
      en: 'Permits driving small and medium passenger buses.',
    },
    minimumAge: 21,
    validityYears: 10,
    feePiasters: 1250000, // 12,500 EGP
    isInternationalEligible: false,
    displayOrder: 6,
  },
  {
    code: 7,
    name: {
      ar: 'الفئة السابعة — الشاحنات والمركبات الثقيلة',
      en: 'Class 7 — Heavy Trucks & Vehicles',
    },
    description: {
      ar: 'تتيح قيادة الشاحنات والمركبات الثقيلة والحافلات الكبيرة.',
      en: 'Permits driving heavy trucks, trailers, and large buses.',
    },
    minimumAge: 21,
    validityYears: 10,
    feePiasters: 1500000, // 15,000 EGP
    isInternationalEligible: false,
    displayOrder: 7,
  },
];

const TEST_TYPES_SEED = [
  {
    code: TEST_TYPE_CODES.VISION,
    sequence: 1,
    title: { ar: 'اختبار النظر (الفحص الطبي)', en: 'Vision & Medical Test' },
    description: {
      ar: 'فحص طبي للتحقق من سلامة البصر والأهلية الصحية للقيادة.',
      en: 'Medical assessment verifying eyesight and visual fitness to drive.',
    },
    feePiasters: 50000, // 500 EGP
    requiresScore: false,
    passingScore: null,
  },
  {
    code: TEST_TYPE_CODES.WRITTEN,
    sequence: 2,
    title: { ar: 'الاختبار النظري (قوانين المرور)', en: 'Written Theory Test' },
    description: {
      ar: 'اختبار في قواعد المرور وإشارات الطريق وسلامة القيادة (يُسجل بالنتيجة من 100).',
      en: 'Traffic laws and road safety exam (recorded with pass/fail and score out of 100).',
    },
    feePiasters: 100000, // 1,000 EGP
    requiresScore: true,
    passingScore: 70,
  },
  {
    code: TEST_TYPE_CODES.PRACTICAL,
    sequence: 3,
    title: { ar: 'اختبار القيادة العملي', en: 'Practical Street Driving Test' },
    description: {
      ar: 'اختبار عملي لتقييم مهارات التحكم بالمركبة والالتزام بقواعد المرور.',
      en: 'On-road driving evaluation of vehicle control and traffic compliance.',
    },
    feePiasters: 150000, // 1,500 EGP
    requiresScore: false,
    passingScore: null,
  },
];

const APPLICATION_TYPES_SEED = [
  {
    code: APPLICATION_TYPE_CODES.NEW_LOCAL_LICENSE,
    title: { ar: 'إصدار رخصة قيادة لأول مرة', en: 'First-Time Local Driving License' },
    description: {
      ar: 'التقديم لاستخراج رخصة قيادة محلية جديدة بعد اجتياز الاختبارات الثلاثة بالترتيب.',
      en: 'Apply for a new local driving license after passing all three sequential tests.',
    },
    feePiasters: 25000, // 250 EGP
    isOnlineEnabled: true,
    requiredDocuments: [DOCUMENT_TYPES.NATIONAL_ID_COPY, DOCUMENT_TYPES.TRAINING_CERTIFICATE],
    displayOrder: 1,
  },
  {
    code: APPLICATION_TYPE_CODES.RETAKE_TEST,
    title: { ar: 'خدمة إعادة فحص', en: 'Test Retake Service' },
    description: {
      ar: 'تحديد موعد جديد لإعادة اختبار سابق لم يتم اجتيازه.',
      en: 'Schedule a retake appointment for a previously failed test.',
    },
    feePiasters: 25000, // 250 EGP
    isOnlineEnabled: true,
    requiredDocuments: [],
    displayOrder: 2,
  },
  {
    code: APPLICATION_TYPE_CODES.RENEW_LICENSE,
    title: { ar: 'تجديد رخصة القيادة', en: 'Driving License Renewal' },
    description: {
      ar: 'تجديد الرخصة المنتهية أو خلال 30 يوماً قبل الانتهاء بعد اجتياز فحص النظر.',
      en: 'Renew an expired license (or within 30 days prior to expiry) with a Vision test.',
    },
    feePiasters: 50000, // 500 EGP
    isOnlineEnabled: true,
    requiredDocuments: [],
    displayOrder: 3,
  },
  {
    code: APPLICATION_TYPE_CODES.REPLACE_LOST_LICENSE,
    title: { ar: 'إصدار بدل رخصة مفقودة', en: 'Lost License Replacement' },
    description: {
      ar: 'إصدار بطاقة بديلة للرخصة المفقودة بشرط أن تكون سارية وغير محجوزة.',
      en: 'Issue a replacement for a lost active, non-detained license.',
    },
    feePiasters: 100000, // 1,000 EGP
    isOnlineEnabled: true,
    requiredDocuments: [],
    displayOrder: 4,
  },
  {
    code: APPLICATION_TYPE_CODES.REPLACE_DAMAGED_LICENSE,
    title: { ar: 'إصدار بدل رخصة تالفة', en: 'Damaged License Replacement' },
    description: {
      ar: 'استبدال البطاقة التالفة بشرط تسليم البطاقة التالفة بالوحدة.',
      en: 'Replace a damaged license card upon physical surrender of the damaged card.',
    },
    feePiasters: 100000, // 1,000 EGP
    isOnlineEnabled: true,
    requiredDocuments: [],
    displayOrder: 5,
  },
  {
    code: APPLICATION_TYPE_CODES.RELEASE_DETAINED_LICENSE,
    title: { ar: 'فك حجز رخصة قيادة', en: 'Release Detained License' },
    description: {
      ar: 'تقديم طلب فك حجز وسداد الغرامة المقررة لاستلام الرخصة.',
      en: 'Request release of a detained license after paying the detention fine.',
    },
    feePiasters: 25000, // 250 EGP
    isOnlineEnabled: true,
    requiredDocuments: [],
    displayOrder: 6,
  },
  {
    code: APPLICATION_TYPE_CODES.NEW_INTERNATIONAL_LICENSE,
    title: { ar: 'إصدار رخصة قيادة دولية', en: 'International Driving License' },
    description: {
      ar: 'متاحة لحاملي الفئة الثالثة السارية وغير المحجوزة، بمدة صلاحية قابلة للتعديل.',
      en: 'Available for active, non-detained Class 3 holders with configurable validity.',
    },
    feePiasters: 100000, // 1,000 EGP
    isOnlineEnabled: true,
    requiredDocuments: [],
    displayOrder: 7,
  },
];

const SETTINGS_SEED = [
  {
    key: 'internationalLicense.validityYears',
    value: 1,
    description: {
      ar: 'مدة صلاحية الرخصة الدولية بالسنوات (لا تتجاوز انتهاء الرخصة المحلية)',
      en: 'International license validity in years (capped at local Class 3 expiry)',
    },
  },
  {
    key: 'renewal.earlyWindowDays',
    value: 30,
    description: {
      ar: 'عدد الأيام المسموح بها لتجديد الرخصة قبل تاريخ الانتهاء',
      en: 'Days before expiration when renewal applications are permitted',
    },
  },
  {
    key: 'booking.holdMinutes',
    value: 15,
    description: {
      ar: 'مدة حجز المقعد المؤقت بالدقائق لحين سداد رسوم الاختبار إلكترونياً',
      en: 'Minutes a self-booked appointment slot is held pending payment',
    },
  },
  {
    key: 'booking.minLeadHours',
    value: 24,
    description: {
      ar: 'الحد الأدنى للساعات قبل موعد الاختبار المسموح للمواطن بحجزه',
      en: 'Minimum hours ahead required for citizen slot booking',
    },
  },
  {
    key: 'booking.maxDaysAhead',
    value: 30,
    description: {
      ar: 'الحد الأقصى للأيام المستقبلية المتاحة لحجز المواعيد',
      en: 'Maximum days in advance for appointment slot booking',
    },
  },
  {
    key: 'booking.rescheduleCutoffHours',
    value: 12,
    description: {
      ar: 'أقل عدد ساعات قبل الموعد لإمكانية إعادة الجدولة بواسطة المواطن',
      en: 'Minimum hours before appointment when citizen rescheduling is allowed',
    },
  },
  {
    key: 'booking.citizenSelfBookingTestTypes',
    value: [TEST_TYPE_CODES.VISION, TEST_TYPE_CODES.WRITTEN],
    description: {
      ar: 'أنواع الاختبارات المتاح للمواطن حجز مواعيدها إلكترونياً',
      en: 'Test types enabled for citizen self-service appointment booking',
    },
  },
  {
    key: 'applications.unpaidExpiryDays',
    value: 7,
    description: {
      ar: 'إلغاء الطلبات غير المسددة تلقائياً بعد هذا العدد من الأيام',
      en: 'Days before unpaid online applications are automatically cancelled',
    },
  },
  {
    key: 'payments.onlineEnabled',
    value: true,
    description: {
      ar: 'تفعيل الدفع الإلكتروني عبر بوابة المواطن',
      en: 'Enable online EGP payment checkout on Citizen Portal',
    },
  },
];

async function upsertMissingCollection(Model, items, keyField) {
  if ((await Model.countDocuments()) >= items.length) {
    return;
  }
  await Model.bulkWrite(
    items.map((item) => ({
      updateOne: {
        filter: { [keyField]: item[keyField] },
        update: { $setOnInsert: item },
        upsert: true,
      },
    })),
    { ordered: false }
  );
}

export async function seedReferenceTables() {
  await upsertMissingCollection(LicenseClass, LICENSE_CLASSES_SEED, 'code');
  await upsertMissingCollection(TestType, TEST_TYPES_SEED, 'code');
  await upsertMissingCollection(ApplicationType, APPLICATION_TYPES_SEED, 'code');
  await upsertMissingCollection(Setting, SETTINGS_SEED, 'key');
}
