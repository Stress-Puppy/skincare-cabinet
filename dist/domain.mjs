import {productPackSize} from './pack-size.mjs';
/** Calendar expiry calculations. Stored dates retain YYYY-MM or YYYY-MM-DD precision. */
const DAY_MS = 86400000;
const STATUSES = new Set(['unopened', 'opened', 'finished']);

function parseDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  // setUTCFullYear also handles years 0001–0099 without Date.UTC's 1900 offset.
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day, time: date.getTime() };
}

/** A month remains a month in storage; only comparison uses its inclusive end. */
function parseBound(value) {
  const day = parseDay(value);
  if (day) return { ...day, startTime: day.time };
  if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value)) return null;
  const [year, month] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12) return null;
  const start = new Date(0), end = new Date(0);
  start.setUTCFullYear(year, month - 1, 1);
  end.setUTCFullYear(year, month, 0);
  return { year, month, day: null, startTime: start.getTime(), time: end.getTime() };
}

function validMonths(value) {
  return Number.isInteger(value) && value >= 1 && value <= 60;
}

/** Today's calendar date in the visitor's local timezone, not UTC. */
export function todayLocal() {
  const date = new Date();
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Add 1–60 calendar months; preserve precision and clamp explicit month-end days. */
export function addMonthsClamped(value, months) {
  const parsed = parseBound(value);
  if (!parsed || !validMonths(months)) return null;
  const monthIndex = parsed.year * 12 + parsed.month - 1 + months;
  const year = Math.floor(monthIndex / 12);
  const month = monthIndex % 12 + 1;
  if (year > 9999) return null;
  const resultMonth = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
  if (parsed.day === null) return resultMonth;
  const monthEnd = new Date(0);
  monthEnd.setUTCFullYear(year, month, 0);
  const day = Math.min(parsed.day, monthEnd.getUTCDate());
  return `${resultMonth}-${String(day).padStart(2, '0')}`;
}

/**
 * Known earliest deadline. Missing values remain unknown, never "safe".
 * `source: both` means package and PAO deadlines coincide.
 * `incomplete` requests date information only when neither known bound yields
 * a deadline. A package date or a calculated PAO date is sufficient.
 * Unopened products with a
 * recorded PAO and no package date can wait until opening without that prompt;
 * their deadline stays unknown, and they are not treated as safe or dated.
 * The deadline itself is inclusive: days=0 is "soon", days<0 "expired".
 * Month-only bounds include the entire month, and the returned deadline retains
 * that precision. A month-only opening date produces a month-only PAO deadline.
 */
export function expiryInfo(product, today = todayLocal()) {
  const current = parseDay(today);
  const status = product?.status;
  if (!product || !current || !STATUSES.has(status)) {
    return { deadline: null, source: 'unknown', days: null, state: status === 'finished' ? 'finished' : 'unknown', incomplete: true };
  }

  const packageDay = parseBound(product.expiryDate);
  const openedDay = parseBound(product.openedDate);
  const validOpened = openedDay && openedDay.startTime <= current.time;
  const validPao = validMonths(product.paoMonths);
  const paoDate = status === 'opened' && validOpened && validPao
    ? addMonthsClamped(product.openedDate, product.paoMonths)
    : null;
  const paoDay = parseBound(paoDate);
  const awaitingOpening = status === 'unopened' && validPao && !product.expiryDate;
  const incomplete = productPackSize(product) !== 'sample' && !packageDay && !paoDay && !awaitingOpening;

  let deadline = null;
  let source = 'unknown';
  if (packageDay && paoDay) {
    deadline = packageDay.time <= paoDay.time ? product.expiryDate : paoDate;
    source = packageDay.time === paoDay.time ? 'both' : packageDay.time < paoDay.time ? 'package' : 'pao';
    // A real supplied day remains useful when it ties an equivalent month end.
    if (source === 'both' && packageDay.day === null && paoDay.day !== null) deadline = paoDate;
  } else if (packageDay) {
    deadline = product.expiryDate;
    source = 'package';
  } else if (paoDay) {
    deadline = paoDate;
    source = 'pao';
  }
  const days = deadline ? (parseBound(deadline).time - current.time) / DAY_MS : null;
  const state = status === 'finished' ? 'finished'
    : days === null ? (awaitingOpening ? 'unopened' : 'unknown')
      : days < 0 ? 'expired'
        : days <= 30 ? 'soon'
          : 'ok';
  return { deadline, source, days, state, incomplete: Boolean(incomplete) };
}
