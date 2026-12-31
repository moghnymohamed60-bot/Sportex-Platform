import { addDays } from '@/shared';

interface Row {
  id: string;
  teamId: string;
  weekday: number;
  startsAt: string;
  endsAt: string;
  facilityId: string | null;
  coachId: string | null;
}

/** Club wall-clock times compare as text, because they are always HH:MM. */
export const overlaps = (
  a: { startsAt: string; endsAt: string },
  b: { startsAt: string; endsAt: string },
) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;

/** Weekly sessions that need the same place or the same coach at the same time. */
export function clashesOf<T extends Row>(rows: T[]) {
  const found: { kind: 'PLACE' | 'COACH'; a: T; b: T }[] = [];
  rows.forEach((a, index) => {
    for (const b of rows.slice(index + 1)) {
      if (a.weekday !== b.weekday || !overlaps(a, b)) continue;
      if (a.facilityId && a.facilityId === b.facilityId) found.push({ kind: 'PLACE', a, b });
      if (a.coachId && a.coachId === b.coachId) found.push({ kind: 'COACH', a, b });
    }
  });
  return found;
}

interface Period {
  startsOn: string;
  endsOn: string;
}

/** The days of a season that fall on one day of the week, without its breaks. */
export function occurrences(
  season: Period & { breaks: Period[] },
  weekday: number,
  notBefore = season.startsOn,
): string[] {
  const days: string[] = [];
  const start = notBefore > season.startsOn ? notBefore : season.startsOn;
  const first = new Date(`${start}T00:00:00Z`).getUTCDay();
  for (
    let day = addDays(start, (weekday - first + 7) % 7);
    day <= season.endsOn;
    day = addDays(day, 7)
  ) {
    if (!season.breaks.some((pause) => day >= pause.startsOn && day <= pause.endsOn)) {
      days.push(day);
    }
  }
  return days;
}

export const minutesOf = ({ startsAt, endsAt }: { startsAt: string; endsAt: string }) => {
  const at = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return at(endsAt) - at(startsAt);
};
