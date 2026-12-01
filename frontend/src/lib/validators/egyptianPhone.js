import { toAsciiDigits } from './egyptianNationalId.js';

export function normalizeEgyptianMobile(rawInput) {
  const digitsConverted = toAsciiDigits(String(rawInput ?? ''));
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
    return { valid: false, reasonCode: 'PHONE_INVALID', e164: null, local: null };
  }

  return {
    valid: true,
    e164: `+2${localNumber}`,
    local: localNumber,
  };
}

export function formatMobileForDisplay(e164OrLocal) {
  const parsed = normalizeEgyptianMobile(e164OrLocal);
  if (!parsed.valid) return e164OrLocal || '';
  const n = parsed.local;
  return `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}`;
}
