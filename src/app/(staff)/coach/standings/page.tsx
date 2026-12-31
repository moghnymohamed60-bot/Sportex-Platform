import { getTranslations } from 'next-intl/server';
import { CoachTeams, NoTeam } from '@/components/coach/parts';
import { LeagueView } from '@/components/league';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead } from '@/components/ui/parts';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('coach.nav.standings');

export default async function CoachStandingsPage({ searchParams }: PageProps<'/coach/standings'>) {
  const actor = await requireRole('COACH');
  const wanted = idOf((await searchParams).team);
  const [t, { league, team, teams }] = await Promise.all([
    getTranslations(),
    services().results.standings(actor, wanted),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        title={t('coach.nav.standings')}
        subtitle={team?.name}
      >
        <ButtonLink href={`/coach/results${wanted ? `?team=${wanted}` : ''}`}>
          {t('coach.nav.results')}
        </ButtonLink>
      </PageHead>
      <CoachTeams teams={teams} current={team?.id} base="/coach/standings" />
      {!team ? (
        <NoTeam />
      ) : league ? (
        <LeagueView league={league} />
      ) : (
        <Card>
          <Empty icon="trophy" title={t('standings.none')} text={t('standings.noneText')} />
        </Card>
      )}
    </>
  );
}
