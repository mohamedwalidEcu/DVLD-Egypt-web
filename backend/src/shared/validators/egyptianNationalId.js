import { EGYPTIAN_GOVERNORATES, GENDERS } from '../../config/constants.js';
import { toAsciiDigits } from '../utils/arabicNormalize.js';
import { getCairoDateString, parseCalendarDateUtc } from '../utils/cairoClock.js';

/**
 * Validates and parses a 14-digit Egyptian National ID structurally:
 *   C YYMMDD GG SSS G K
 *   - Pos 1: Century ('2' = 1900s, '3' = 2000s)
 *   - Pos 2-7: Birth date YYMMDD (must be a real calendar date <= today in Africa/Cairo)
 *   - Pos 8-9: Governorate code from approved mapping
 *   - Pos 13: Gender parity (odd = male, even = female)
 *   - Pos 14: Check digit is NOT validated (algorithm is not officially published)
 *
 * NOTE: Structural validation proves format validity only, not real-world identity ownership.
 */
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
  const month = cleaned.slice(3, 5);
  const day = cleaned.slice(5, 7);
  const dobStr = `${year}-${month}-${day}`;

  const dobDate = parseCalendarDateUtc(dobStr);
  if (!dobDate) {
    return { valid: false, reasonCode: 'NID_BIRTHDATE_INVALID', normalized: cleaned };
  }

  const todayCairo = getCairoDateString();
  if (dobStr > todayCairo) {
    return { valid: false, reasonCode: 'NID_BIRTHDATE_FUTURE', normalized: cleaned };
  }

  const governorateCode = cleaned.slice(7, 9);
  const governorate = EGYPTIAN_GOVERNORATES[governorateCode];
  if (!governorate) {
    return { valid: false, reasonCode: 'NID_GOVERNORATE_INVALID', normalized: cleaned };
  }

  const genderDigit = Number(cleaned[12]);
  const gender = genderDigit % 2 === 1 ? GENDERS.MALE : GENDERS.FEMALE;

  return {
    valid: true,
    normalized: cleaned,
    dateOfBirth: dobStr,
    dateOfBirthUtc: dobDate,
    governorateCode,
    governorate,
    gender,
  };
}
