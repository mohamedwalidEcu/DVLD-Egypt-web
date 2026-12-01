import { CAIRO_TIMEZONE } from '../../config/constants.js';

// Overridable clock source so unit/integration tests can freeze or advance dates deterministically
let nowProvider = () => new Date();

export function setClockProvider(fn) {
  nowProvider = fn;
}

export function resetClockProvider() {
  nowProvider = () => new Date();
}

export function getNow() {
  return nowProvider();
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Africa/Cairo timezone.
 */
export function getCairoDateString(date = getNow()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Parses a YYYY-MM-DD string into a UTC midnight Date object for date-only fields (DOB, expiry).
 */
export function parseCalendarDateUtc(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return utcDate;
}

/**
 * Formats a Date as YYYY-MM-DD in UTC (for calendar-only fields stored at UTC midnight).
 */
export function formatUtcCalendarDate(date) {
  return date.toISOString().slice(0, 10);
}

function getCairoOffsetMs(utcDate) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(utcDate);
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(m.hour) === 24 ? 0 : Number(m.hour);
  const cairoAsUtc = Date.UTC(
    Number(m.year),
    Number(m.month) - 1,
    Number(m.day),
    hour,
    Number(m.minute),
    Number(m.second)
  );
  const alignedUtc = Date.UTC(
    utcDate.getUTCFullYear(),
    utcDate.getUTCMonth(),
    utcDate.getUTCDate(),
    utcDate.getUTCHours(),
    utcDate.getUTCMinutes(),
    utcDate.getUTCSeconds()
  );
  return cairoAsUtc - alignedUtc;
}

/**
 * Returns the UTC [start, end] Date bounds corresponding to a calendar date (YYYY-MM-DD) in Africa/Cairo.
 */
export function getCairoDayRange(dateStr = getCairoDateString()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date string for getCairoDayRange: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const approxStart = new Date(Date.UTC(year, month - 1, day, 0, 0, 0) - 2 * 60 * 60 * 1000);
  const approxEnd = new Date(Date.UTC(year, month - 1, day, 23, 59, 59) - 2 * 60 * 60 * 1000);

  const start = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - getCairoOffsetMs(approxStart));
  const end = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - getCairoOffsetMs(approxEnd));

  return { start, end };
}
