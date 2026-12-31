import { getTranslations } from 'next-intl/server';
import { calendarFile } from '@/lib/ics';
import { idOf } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

const HALF_HOUR = 30 * 60_000;

/** The next check-up. The file says nothing about the injury, because calendars are often shared. */
export async function GET(request: Request) {
  const actor = await requireRole('MEMBER');
  const member = idOf(new URL(request.url).searchParams.get('member') ?? undefined);
  const [t, data] = await Promise.all([getTranslations(), services().recovery.get(actor, member)]);
  const checkUp = data.plan?.sections.checkUp;
  if (!data.plan || !checkUp) return new Response(null, { status: 404 });
  return calendarFile('sportex-check-up', [
    {
      id: data.plan.id,
      title: t('recovery.checkUp', {
        doctor: data.doctor?.fullName ?? t('recovery.medicalTeam'),
      }),
      startsAt: checkUp.at,
      endsAt: new Date(Date.parse(checkUp.at) + HALF_HOUR).toISOString(),
      place: checkUp.place,
    },
  ]);
}
