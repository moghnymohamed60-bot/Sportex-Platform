import { z } from 'zod';
import { addDays, daysBetween } from '../lib/time';

export const periodKinds = ['month', 'quarter', 'year'] as const;
export type PeriodKind = (typeof periodKinds)[number];
interface Span {
  from: string;
  to: string;
}
/** A calendar month, quarter or year. `at` names it: 2026-12, 2026-Q4 or 2026. */
export interface Period extends Span {
  by: PeriodKind;
  at: string;
}
export const periodQuerySchema = z.object({
  by: z.enum(periodKinds).optional(),
  at: z
    .string()
    .regex(/^20\d\d(-(0[1-9]|1[0-2])|-Q[1-4])?$/)
    .optional(),
});
export type PeriodQuery = z.infer<typeof periodQuerySchema>;

const MONTHS = { month: 1, quarter: 3, year: 12 };
const monthsOf = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
const firstOf = (months: number) =>
  `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, '0')}-01`;

/** The period of this kind that holds a day. */
export function periodOn(by: PeriodKind, day: string): Period {
  const length = MONTHS[by];
  const start = Math.floor(monthsOf(day) / length) * length;
  const from = firstOf(start);
  const year = from.slice(0, 4);
  return {
    by,
    at:
      by === 'month'
        ? from.slice(0, 7)
        : by === 'quarter'
          ? `${year}-Q${(start % 12) / 3 + 1}`
          : year,
    from,
    to: addDays(firstOf(start + length), -1),
  };
}

/** The period that is asked for. An unknown or a future one gives the one that runs today. */
export function periodFrom({ by = 'month', at }: PeriodQuery, today: string): Period {
  const now = periodOn(by, today);
  if (!at) return now;
  const quarter = /Q(\d)$/.exec(at);
  const day = quarter
    ? `${at.slice(0, 4)}-${String(Number(quarter[1]) * 3).padStart(2, '0')}-01`
    : at.length === 7
      ? `${at}-01`
      : `${at}-01-01`;
  const found = periodOn(by, day);
  return found.from > now.from ? now : found;
}

/** The period that lies a number of periods away. */
export const movePeriod = ({ by, from }: Period, count: number) =>
  periodOn(by, firstOf(monthsOf(from) + count * MONTHS[by]));

/**
 * What a period is compared with. A period that still runs is compared with as many days of the
 * earlier one, because six days say nothing beside a full month.
 */
export function comparedWith(period: Period, today: string) {
  const running = today < period.to;
  const until = running ? today : period.to;
  const same = (other: Period): Span => {
    const day = addDays(other.from, daysBetween(period.from, until));
    return { from: other.from, to: running && day < other.to ? day : other.to };
  };
  const months = MONTHS[period.by];
  return {
    running,
    until,
    previous: same(movePeriod(period, -1)),
    lastYear: same(movePeriod(period, -12 / months)),
    /** From 1 January to the end of the period. */
    year: { from: `${period.from.slice(0, 4)}-01-01`, to: until },
  };
}

/** As many days, right before any other span of days. */
export const daysBefore = ({ from, to }: Span): Span => ({
  from: addDays(from, -daysBetween(from, to) - 1),
  to: addDays(from, -1),
});
