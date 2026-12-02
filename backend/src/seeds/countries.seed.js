import { Country } from '../modules/reference/country.model.js';

const COUNTRIES_SEED = [
  { code: 'EG', name: { ar: 'مصر', en: 'Egypt' } },
  { code: 'SA', name: { ar: 'المملكة العربية السعودية', en: 'Saudi Arabia' } },
  { code: 'AE', name: { ar: 'الإمارات العربية المتحدة', en: 'United Arab Emirates' } },
  { code: 'KW', name: { ar: 'الكويت', en: 'Kuwait' } },
  { code: 'QA', name: { ar: 'قطر', en: 'Qatar' } },
  { code: 'BH', name: { ar: 'البحرين', en: 'Bahrain' } },
  { code: 'OM', name: { ar: 'عُمان', en: 'Oman' } },
  { code: 'JO', name: { ar: 'الأردن', en: 'Jordan' } },
  { code: 'LB', name: { ar: 'لبنان', en: 'Lebanon' } },
  { code: 'PS', name: { ar: 'فلسطين', en: 'Palestine' } },
  { code: 'IQ', name: { ar: 'العراق', en: 'Iraq' } },
  { code: 'SY', name: { ar: 'سوريا', en: 'Syria' } },
  { code: 'SD', name: { ar: 'السودان', en: 'Sudan' } },
  { code: 'LY', name: { ar: 'ليبيا', en: 'Libya' } },
  { code: 'TN', name: { ar: 'تونس', en: 'Tunisia' } },
  { code: 'DZ', name: { ar: 'الجزائر', en: 'Algeria' } },
  { code: 'MA', name: { ar: 'المغرب', en: 'Morocco' } },
  { code: 'GB', name: { ar: 'المملكة المتحدة', en: 'United Kingdom' } },
  { code: 'US', name: { ar: 'الولايات المتحدة', en: 'United States' } },
  { code: 'DE', name: { ar: 'ألمانيا', en: 'Germany' } },
  { code: 'FR', name: { ar: 'فرنسا', en: 'France' } },
  { code: 'IT', name: { ar: 'إيطاليا', en: 'Italy' } },
];

export async function seedCountries() {
  if ((await Country.countDocuments()) >= COUNTRIES_SEED.length) {
    return;
  }
  await Country.bulkWrite(
    COUNTRIES_SEED.map((country) => ({
      updateOne: {
        filter: { code: country.code },
        update: { $setOnInsert: { ...country, isActive: true } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
}
