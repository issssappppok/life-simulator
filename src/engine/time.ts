// Calendar helpers. A "day" is the integer number of days since 1970-01-01 (UTC).

const MS_DAY = 86_400_000;

export interface DateParts { y: number; m: number; d: number; wd: number; }

export function dayFrom(y: number, m: number, d: number): number {
  return Math.floor(Date.UTC(y, m - 1, d) / MS_DAY);
}

export function dateOf(day: number): DateParts {
  const dt = new Date(day * MS_DAY);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), wd: dt.getUTCDay() };
}

export function yearOf(day: number) {
  return new Date(day * MS_DAY).getUTCFullYear();
}

export function ageOn(birthDay: number, day: number): number {
  const b = dateOf(birthDay);
  const n = dateOf(day);
  let age = n.y - b.y;
  if (n.m < b.m || (n.m === b.m && n.d < b.d)) age -= 1;
  return Math.max(0, age);
}

/** Fractional age in years (for smooth curves). */
export function ageExact(birthDay: number, day: number): number {
  return Math.max(0, (day - birthDay) / 365.2425);
}

export function addMonths(day: number, n: number): number {
  const p = dateOf(day);
  const total = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  const dim = daysInMonth(y, m);
  return dayFrom(y, m, Math.min(p.d, dim));
}

export function addYears(day: number, n: number): number {
  return addMonths(day, n * 12);
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatDate(day: number, style: 'long' | 'short' | 'month' | 'iso' = 'long'): string {
  const p = dateOf(day);
  switch (style) {
    case 'short': return `${p.d} ${MONTHS_SHORT[p.m - 1]} ${p.y}`;
    case 'month': return `${MONTHS[p.m - 1]} ${p.y}`;
    case 'iso': return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
    default: return `${WEEKDAYS[p.wd]}, ${p.d} ${MONTHS[p.m - 1]} ${p.y}`;
  }
}

export function isWeekday(day: number) {
  const wd = dateOf(day).wd;
  return wd >= 1 && wd <= 5;
}

/** Next calendar day (>= from) matching month/day. */
export function nextDate(from: number, m: number, d: number): number {
  const p = dateOf(from);
  let cand = dayFrom(p.y, m, d);
  if (cand < from) cand = dayFrom(p.y + 1, m, d);
  return cand;
}

export function formatDuration(days: number): string {
  if (days < 14) return `${days} day${days === 1 ? '' : 's'}`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  if (days < 730) return `${Math.round(days / 30.4)} months`;
  return `${(days / 365.25).toFixed(1)} years`;
}
