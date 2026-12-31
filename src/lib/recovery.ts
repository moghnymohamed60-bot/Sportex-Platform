import type { RecoveryPlan } from '@/shared';
import { daysBetween } from './time';

/** Where the player is on the way back. The day before the plan starts counts as day 1. */
export function progress(
  { startsOn, returnOn, sections }: Pick<RecoveryPlan, 'startsOn' | 'returnOn' | 'sections'>,
  today: string,
) {
  const day = Math.max(1, daysBetween(startsOn, today) + 1);
  const total = returnOn ? Math.max(1, daysBetween(startsOn, returnOn)) : null;
  const later = sections.roadmap.findIndex(({ from }) => from > today);
  const step = later === -1 ? sections.roadmap.length - 1 : Math.max(0, later - 1);
  return {
    day,
    total,
    share: total ? Math.min(1, day / total) : 0,
    step,
    weeksLeft: returnOn ? Math.max(0, Math.round(daysBetween(today, returnOn) / 7)) : null,
  };
}
export const dayOfPlan = (startsOn: string, day: string) => daysBetween(startsOn, day) + 1;
/** "Dr. Nour" for Dr. Nour Hassan. */
export const shortDoctor = (name: string) => name.split(/\s+/).slice(0, 2).join(' ');
