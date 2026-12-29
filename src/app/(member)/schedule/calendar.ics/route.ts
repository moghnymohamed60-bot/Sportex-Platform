import { getTranslations } from 'next-intl/server';
import { drillLine, sessionTitle } from '@/components/member/session';
import { calendarFile } from '@/lib/ics';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { addDays } from '@/shared';

const WEEKS = 4;

/** The sessions of the next four weeks. */
export async function GET() {
  const actor = await requireRole('MEMBER');
  const { training } = services();
  const t = await getTranslations();
  const first = await training.schedule(actor);
  const rest = await Promise.all(
    Array.from({ length: WEEKS - 1 }, (_, week) =>
      training.schedule(actor, addDays(first.today, 7 * (week + 1))),
    ),
  );
  const sessions = [first, ...rest]
    .flatMap((week) => week.days.flatMap((day) => day.sessions))
    .filter((session) => session.type !== 'REST' && session.endsAt >= first.now);
  return calendarFile(
    'sportex-schedule',
    sessions.map((session) => ({
      id: session.id,
      title: `${sessionTitle(t, session)} (${session.teamName})`,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      place: session.location,
      text: session.drills.map(drillLine).join('\n') || session.summary,
    })),
  );
}
