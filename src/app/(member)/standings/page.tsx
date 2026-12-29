import { getTranslations } from 'next-intl/server';
import { LeagueView } from '@/components/league';
import { TeamTabs } from '@/components/member/team-tabs';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead } from '@/components/ui/parts';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('standings.board');

export default async function StandingsPage({ searchParams }: PageProps<'/standings'>) {
  const actor = await requireRole('MEMBER');
  const team = idOf((await searchParams).team);
  const [t, { league, teams }] = await Promise.all([
    getTranslations(),
    services().training.standings(actor, team),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: t('dashboard.title'), href: '/dashboard' }]}
        title={t('standings.board')}
      >
        <ButtonLink href="/dashboard" variant="outline">
          ‹ {t('dashboard.title')}
        </ButtonLink>
      </PageHead>
      <TeamTabs
        teams={teams}
        current={league?.team.id ?? team ?? teams[0]?.id ?? ''}
        base="/standings"
      />
      {league ? (
        <LeagueView league={league} />
      ) : (
        <Card>
          <Empty icon="trophy" title={t('standings.none')} text={t('standings.noneText')} />
        </Card>
      )}
    </>
  );
}
