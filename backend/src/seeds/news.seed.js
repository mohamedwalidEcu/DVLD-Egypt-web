import { NewsArticle } from '../modules/news/news.model.js';

const INITIAL_NEWS_SEED = [
  {
    slug: 'dvld-digital-portal-launch',
    title: {
      ar: 'إطلاق البوابة الرقمية الموحدة لخدمات رخص القيادة في مصر',
      en: 'Launch of the Unified Digital Portal for Egyptian Driving License Services',
    },
    summary: {
      ar: 'يمكن للمواطنين الآن تقديم طلبات إصدار وتجديد واستبدال الرخص وحجز الاختبارات إلكترونياً بالجنيه المصري.',
      en: 'Citizens can now submit first-time, renewal, and replacement license applications and book test slots online in EGP.',
    },
    content: {
      ar: '<p>أعلنت إدارة ترخيص السواقين والمركبات عن تفعيل المنصة الرقمية الموحدة لخدمة المواطنين إلكترونياً على مدار الساعة.</p><ul><li>تقديم طلبات الرخص المحلية السبع والدولية إلكترونياً.</li><li>متابعة حالة الطلبات وسجل المدفوعات والإيصالات بالجنيه المصري.</li><li>حجز مواعيد اختبارات النظر والكتابة ومتابعة النتائج فورياً.</li></ul>',
      en: '<p>The Driving and Vehicle License Department has activated its unified digital portal for 24/7 citizen self-service.</p><ul><li>Submit applications across all 7 licensing services online.</li><li>Track real-time application progress and EGP payment receipts.</li><li>Book eligible Vision and Written test slots with live seat capacity.</li></ul>',
    },
    status: 'published',
    publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    isPinned: true,
    isDeleted: false,
  },
  {
    slug: 'self-booking-vision-written-guide',
    title: {
      ar: 'إرشادات حجز اختبارات النظر والكتابة والقيادة العملية',
      en: 'Guidelines for Booking Vision, Written, and Practical Driving Tests',
    },
    summary: {
      ar: 'توضيح قواعد التسلسل الإلزامي للاختبارات وإجراءات إعادة الاختبار في حالة الرسوب.',
      en: 'Overview of mandatory sequential testing rules and linked retake booking steps.',
    },
    content: {
      ar: '<p>يخضع المتقدمون لرخصة القيادة لأول مرة لاختبارات متسلسلة تبدأ بفحص النظر، ثم الاختبار النظري (الكتابة)، وأخيراً اختبار القيادة العملي بالوحدة المرورية.</p><p>يتاح الحجز الذاتي إلكترونياً لاختبارَي النظر والكتابة، بينما يتم تنسيق اختبار القيادة العملي مباشرة عبر موظف وحدة المرور.</p>',
      en: '<p>First-time applicants complete sequential assessments starting with Vision, followed by Written, and concluding with Practical driving evaluation.</p><p>Self-booking is enabled online for Vision and Written exams, while Practical driving tests are scheduled at the branch counter.</p>',
    },
    status: 'published',
    publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    isPinned: false,
    isDeleted: false,
  },
];

export async function seedInitialNews() {
  const count = await NewsArticle.countDocuments();
  if (count > 0) return;

  for (const item of INITIAL_NEWS_SEED) {
    await NewsArticle.updateOne(
      { slug: item.slug },
      { $setOnInsert: item },
      { upsert: true }
    );
  }
}
