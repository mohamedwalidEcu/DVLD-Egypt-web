import { toAsciiDigits } from '../utils/arabicNormalize.js';

/**
 * Validates an Egyptian mobile phone number and normalizes it to E.164 (+201XXXXXXXXX).
 * Supported networks: 010 (Vodafone), 011 (e& / Etisalat), 012 (Orange), 015 (WE).
 * Accepted input forms: 01XXXXXXXXX, +201XXXXXXXXX, 00201XXXXXXXXX, 201XXXXXXXXX.
 */
export function normalizeEgyptianMobile(rawInput) {
  const digitsConverted = toAsciiDigits(String(rawInput ?? ''));
  // Strip spaces, dashes, and parentheses while keeping leading '+' if present
  const compact = digitsConverted.replace(/[\s\-()]/g, '');

  let localNumber = compact;
  if (compact.startsWith('+20')) {
    localNumber = `0${compact.slice(3)}`;
  } else if (compact.startsWith('0020')) {
    localNumber = `0${compact.slice(4)}`;
  } else if (compact.startsWith('20') && compact.length === 12) {
    localNumber = `0${compact.slice(2)}`;
  }

  if (!/^01[0125]\d{8}$/.test(localNumber)) {
    return {
      valid: false,
      reasonCode: 'PHONE_INVALID',
      e164: null,
      local: null,
    };
  }

  return {
    valid: true,
    e164: `+2${localNumber}`,
    local: localNumber,
  };
}
