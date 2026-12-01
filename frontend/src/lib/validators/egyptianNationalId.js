import { EGYPTIAN_GOVERNORATES } from '../../constants/governorates.js';

const ARABIC_INDIC_MAP = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

export function toAsciiDigits(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[٠-٩۰-۹]/g, (char) => ARABIC_INDIC_MAP[char] ?? char);
}

function getTodayCairoString() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function parseEgyptianNationalId(rawInput) {
  const cleaned = toAsciiDigits(String(rawInput ?? '')).replace(/\s+/g, '');

  if (!/^\d{14}$/.test(cleaned)) {
    return { valid: false, reasonCode: 'NID_FORMAT_INVALID', normalized: cleaned };
  }

  const centuryDigit = cleaned[0];
  if (centuryDigit !== '2' && centuryDigit !== '3') {
    return { valid: false, reasonCode: 'NID_CENTURY_INVALID', normalized: cleaned };
  }

  const centuryBase = centuryDigit === '2' ? 1900 : 2000;
  const year = centuryBase + Number(cleaned.slice(1, 3));
  const month = Number(cleaned.slice(3, 5));
  const day = Number(cleaned.slice(5, 7));

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return { valid: false, reasonCode: 'NID_BIRTHDATE_INVALID', normalized: cleaned };
  }

  const dobStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (dobStr > getTodayCairoString()) {
    return { valid: false, reasonCode: 'NID_BIRTHDATE_FUTURE', normalized: cleaned };
  }

  const governorateCode = cleaned.slice(7, 9);
  const governorate = EGYPTIAN_GOVERNORATES[governorateCode];
  if (!governorate) {
    return { valid: false, reasonCode: 'NID_GOVERNORATE_INVALID', normalized: cleaned };
  }

  const genderDigit = Number(cleaned[12]);
  const gender = genderDigit % 2 === 1 ? 'male' : 'female';

  return {
    valid: true,
    normalized: cleaned,
    dateOfBirth: dobStr,
    governorateCode,
    governorate,
    gender,
  };
}
