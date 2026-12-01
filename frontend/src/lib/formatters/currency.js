/**
 * Formats integer piasters (100 piasters = 1 EGP) into localized EGP strings.
 * Dollar signs ($) and automatic currency conversion are strictly forbidden.
 */
export function formatEGP(amountPiasters, locale = 'ar') {
  const safePiasters = Number.isFinite(Number(amountPiasters)) ? Number(amountPiasters) : 0;
  const egpAmount = safePiasters / 100;
  const intlLocale = locale === 'en' ? 'en-EG' : 'ar-EG';

  const formattedNumber = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(egpAmount);

  return locale === 'en' ? `EGP ${formattedNumber}` : `${formattedNumber} ج.م.`;
}
