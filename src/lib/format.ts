import type { Period } from '@/shared';

const LOCALE = 'en-GB';
const ZONE = 'Africa/Cairo';

/** A calendar day such as 2026-12-05 is the same everywhere. A moment is shown in club time. */
const show = (value: string | Date, options: Intl.DateTimeFormatOptions) => {
  const isDay = typeof value === 'string' && value.length === 10;
  const date = new Date(isDay ? `${value}T00:00:00Z` : value);
  return new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: isDay ? 'UTC' : ZONE }).format(
    date,
  );
};

/** "Sat 5 Dec" */
export const shortDay = (value: string) =>
  show(value, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
/** "5 Dec" */
export const dayMonth = (value: string) => show(value, { day: 'numeric', month: 'short' });
/** "5" */
export const dayNumber = (value: string) => show(value, { day: 'numeric' });
/** "5 Dec 2026" */
export const date = (value: string) =>
  show(value, { day: 'numeric', month: 'short', year: 'numeric' });
/** "Saturday 5 December" */
export const fullDay = (value: string) =>
  show(value, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
/** "Saturday 5 December 2026" */
export const longDay = (value: string) =>
  show(value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');
export const weekday = (value: string) => show(value, { weekday: 'long' });
export const shortWeekday = (value: string) => show(value, { weekday: 'short' });
/** "December 2026" */
export const monthYear = (value: string) =>
  show(value.length === 7 ? `${value}-01` : value, { month: 'long', year: 'numeric' });
/** "Dec 2026" */
export const shortMonthYear = (value: string) =>
  show(`${value}-01`, { month: 'short', year: 'numeric' });
export const month = (value: string) =>
  show(value.length === 7 ? `${value}-01` : value, { month: 'long' });
export const shortMonth = (value: string) =>
  show(value.length === 7 ? `${value}-01` : value, { month: 'short' });
/** "10:00 AM" */
export const time = (value: string) =>
  show(value, { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
/** "10:00 AM – 12:00 PM" */
export const timeRange = (from: string, to: string) => `${time(from)} – ${time(to)}`;
/** "Sat 5 Dec, 11:20 AM" */
export const moment = (value: string) => `${shortDay(value)}, ${time(value)}`;
/** "18:15", for time fields. */
export const clock = (value: string) =>
  show(value, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** "5:30 PM" for a stored 17:30. Midnight can be written as 24:00. */
export const hour = (value: string) => time(`2026-12-06T${value}:00+02:00`);
export const hourRange = (from: string, to: string) => `${hour(from)} – ${hour(to)}`;
/** "Sunday" for 0. */
export const dayName = (number: number) =>
  weekday(`2026-12-${String(6 + number).padStart(2, '0')}`);

/** The club day of a moment, as YYYY-MM-DD. */
export const clubDay = (value: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(value));

/** "1,500" for 150000 piastres. */
export const pounds = (piastres: number) =>
  (piastres / 100).toLocaleString('en', { maximumFractionDigits: 2 });

/** "+12.5%" for 0.125. */
export const change = (share: number) =>
  new Intl.NumberFormat(LOCALE, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(share);
/** "12.5%" for 0.125. */
export const percent = (share: number) =>
  new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 }).format(share);

/** "December 2026", "Q4 2026" or "2026". */
export const periodName = ({ by, at }: Pick<Period, 'by' | 'at'>) =>
  by === 'month' ? monthYear(at) : by === 'quarter' ? `${at.slice(5)} ${at.slice(0, 4)}` : at;
/** "1 Dec 2026 – 6 Dec 2026" */
export const days = ({ from, to }: { from: string; to: string }) => `${date(from)} – ${date(to)}`;

/** "HT" for Haya Tanany. Titles such as "Dr." do not count. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => !word.endsWith('.'))
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();
export const firstName = (name: string) =>
  name.split(/\s+/).find((word) => !word.endsWith('.')) ?? name;

/** Parts of one line with a dot between them. */
export const dots = (...parts: (string | number | null | undefined | false)[]) =>
  parts.filter((part) => part || part === 0).join(' • ');

/** Hours in a row become one range: "4:00 PM – 6:00 PM, 8:00 PM – 9:00 PM". */
export function hourRanges(hours: string[]): string {
  const HOUR = 3_600_000;
  const ranges: [number, number][] = [];
  for (const start of hours.map((hour) => Date.parse(hour)).sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && last[1] === start) last[1] = start + HOUR;
    else ranges.push([start, start + HOUR]);
  }
  return ranges
    .map(([from, to]) => timeRange(new Date(from).toISOString(), new Date(to).toISOString()))
    .join(', ');
}
