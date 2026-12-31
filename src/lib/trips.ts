import * as f from './format';
import { daysBetween } from './time';
import type { Trip } from '@/shared';

type Dates = Pick<Trip, 'startsAt' | 'endsAt'>;
const daysOf = ({ startsAt, endsAt }: Dates) => [f.clubDay(startsAt), f.clubDay(endsAt)] as const;

/** From here on, the chip says that there are only a few. */
export const FEW_SEATS = 5;

/** "Sat 12 Dec", or "Thu 24 – Sat 26 Dec" for more days. */
export function tripDays(trip: Dates): string {
  const [first, last] = daysOf(trip);
  if (first === last) return f.shortDay(first);
  const start =
    first.slice(0, 7) === last.slice(0, 7)
      ? `${f.shortWeekday(first)} ${f.dayNumber(first)}`
      : f.shortDay(first);
  return `${start} – ${f.shortDay(last)}`;
}

export const tripLength = (trip: Dates) => {
  const [first, last] = daysOf(trip);
  return daysBetween(first, last) + 1;
};
