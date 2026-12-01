/**
 * Selects the localized string from an { ar, en } object with graceful fallback.
 */
export function pickLocalized(localizedObj, language = 'ar') {
  if (!localizedObj) return '';
  if (typeof localizedObj === 'string') return localizedObj;
  return localizedObj[language] || localizedObj.ar || localizedObj.en || '';
}

export function formatSlotLocation(location, language = 'ar') {
  if (!location) return '—';
  if (language === 'ar' && location === 'Cairo Central Traffic Unit') {
    return 'وحدة مرور القاهرة المركزية';
  }
  return location;
}

export function pickPersonDisplayName(person, language = 'ar') {
  if (!person) return '';
  const buildParts = (n) =>
    n ? [n.first, n.second, n.third, n.last].filter(Boolean).join(' ') : '';
  const arName = person.fullName || buildParts(person.name);
  const enName = person.fullNameEn || buildParts(person.nameEn);
  if (language === 'en') {
    return enName || arName;
  }
  return arName || enName;
}
