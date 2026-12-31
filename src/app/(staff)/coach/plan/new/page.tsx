import { getTranslations } from 'next-intl/server';
import { CoachTeams, NoTeam } from '@/components/coach/parts';
import { SessionForm } from '@/components/coach/session-form';
import { PageHead } from '@/components/ui/parts';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { coachPlanQuerySchema } from '@/shared';

export const generateMetadata = titled('coach.add.heading');

export default async function NewSessionPage({ searchParams }: PageProps<'/coach/plan/new'>) {
  const actor = await requireRole('COACH');
  const query = await searchParams;
  const wanted = idOf(query.team);
  const day = coachPlanQuerySchema.safeParse({ day: one(query.day) }).data?.day;
  const { plans, players } = services();
  const [t, { team, teams, today, opponents }, roster] = await Promise.all([
    getTranslations(),
    plans.plan(actor, wanted),
    players.list(actor, wanted),
  ]);
  // Only the names count here. Whether a place is free is asked once there is a time.
  const places = await plans.places(actor, { day: today, from: '00:00', to: '00:01' });
  return (
    <>
      <PageHead
        trail={[
          { label: t('coach.role'), href: '/coach' },
          { label: t('coach.plan.title'), href: '/coach/plan' },
        ]}
        title={t('coach.add.heading')}
        subtitle={t('coach.add.subtitle')}
      />
      <CoachTeams teams={teams} current={team?.id} base="/coach/plan/new" />
      {team ? (
        <SessionForm
          key={team.id}
          teamId={team.id}
          today={today}
          day={day && day >= today ? day : ''}
          opponents={opponents}
          players={roster.players.length}
          held={roster.players
            .filter(({ status }) => status === 'MEDICAL_HOLD')
            .map(({ name }) => name)}
          places={places.items}
        />
      ) : (
        <NoTeam />
      )}
    </>
  );
}
