const CAIRO_TZ = 'Africa/Cairo';

export function formatCairoDate(isoOrDate, locale = 'ar') {
  if (!isoOrDate) return '—';
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ar-EG', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatCairoDateTime(isoOrDate, locale = 'ar') {
  if (!isoOrDate) return '—';
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ar-EG', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
