import { getTranslations } from 'next-intl/server';
import { AttendanceForm } from '@/components/coach/attendance-form';
import { CoachTeams, NoTeam } from '@/components/coach/parts';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead } from '@/components/ui/parts';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('coach.attendance.title');

export default async function AttendancePage({ searchParams }: PageProps<'/coach/attendance'>) {
  const actor = await requireRole('COACH');
  const query = await searchParams;
  const [t, { team, teams, sessions, session, players }] = await Promise.all([
    getTranslations(),
    orNotFound(services().attendance.sheet(actor, idOf(query.team), idOf(query.session))),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        here={t('coach.nav.attendance')}
        title={t('coach.attendance.title')}
        subtitle={t('coach.attendance.hint')}
      />
      <CoachTeams teams={teams} current={team?.id} base="/coach/attendance" />
      {!team ? (
        <NoTeam />
      ) : session ? (
        <AttendanceForm
          key={session.id}
          teamId={team.id}
          sessions={sessions}
          session={session}
          players={players}
        />
      ) : (
        <Card>
          <Empty
            icon="calendar"
            title={t('coach.attendance.none')}
            text={t('coach.attendance.noneText')}
          >
            <ButtonLink href={`/coach/plan?team=${team.id}`}>{t('coach.plan.title')}</ButtonLink>
          </Empty>
        </Card>
      )}
    </>
  );
}
