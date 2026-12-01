const ARABIC_INDIC_MAP = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

/**
 * Converts Arabic-Indic and Persian-Indic digits to standard ASCII digits.
 */
export function toAsciiDigits(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[٠-٩۰-۹]/g, (char) => ARABIC_INDIC_MAP[char] ?? char);
}

/**
 * Normalizes Arabic and English names for consistent indexed searching
 * (unifies Alef/Hamza, Taa Marbuta, Yaa, strips diacritics, lowercases Latin).
 */
export function normalizeSearchName(value) {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // Strip diacritics & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
