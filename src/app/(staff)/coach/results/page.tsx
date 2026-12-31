import { getTranslations } from 'next-intl/server';
import { CoachTeams, NoTeam } from '@/components/coach/parts';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { outcome } from '@/lib/ordinal';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { MatchRef } from '@/shared';

export const generateMetadata = titled('coach.nav.results');

export default async function ResultsPage({ searchParams }: PageProps<'/coach/results'>) {
  const actor = await requireRole('COACH');
  const wanted = idOf((await searchParams).team);
  const [t, { team, teams, nextMatch, missing, results }] = await Promise.all([
    getTranslations(),
    services().results.overview(actor, wanted),
  ]);
  const about = (match: MatchRef) => (
    <div className="min-w-40 grow">
      <p className="font-bold">{t('session.versus', { opponent: match.opponent })}</p>
      <p className="text-xs text-steel">
        {f.dots(
          f.shortDay(match.startsAt),
          f.time(match.startsAt),
          match.location,
          t(`venue.${match.venue}`),
          match.round !== null && t('standings.round', { round: match.round }),
        )}
      </p>
    </div>
  );
  const row = 'flex flex-wrap items-center gap-4 py-4 first:pt-0 last:pb-0';
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        title={t('coach.nav.results')}
        subtitle={t('coach.results.subtitle')}
      >
        <ButtonLink href={`/coach/standings${wanted ? `?team=${wanted}` : ''}`} variant="outline">
          {t('coach.results.table')}
        </ButtonLink>
      </PageHead>
      <CoachTeams teams={teams} current={team?.id} base="/coach/results" />
      {!team ? (
        <NoTeam />
      ) : !nextMatch && !missing.length && !results.length ? (
        <Card>
          <Empty icon="trophy" title={t('coach.results.none')} text={t('coach.results.noneText')}>
            <ButtonLink href={`/coach/plan/new?team=${team.id}`}>{t('coach.add.title')}</ButtonLink>
          </Empty>
        </Card>
      ) : (
        <div className="space-y-5">
          {missing.length > 0 && (
            <Card title={t('coach.results.missing')}>
              <ul className="divide-y divide-border">
                {missing.map((match) => (
                  <li key={match.id} className={row}>
                    {about(match)}
                    <ButtonLink href={`/coach/results/${match.id}`}>
                      {t('coach.results.record')}
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {nextMatch && (
            <Card title={t('coach.results.next')}>
              <div className={row}>
                {about(nextMatch)}
                <ButtonLink href={`/coach/results/${nextMatch.id}`} variant="outline">
                  {t('coach.results.record')}
                </ButtonLink>
              </div>
            </Card>
          )}
          {results.length > 0 && (
            <Card title={t('standings.results')}>
              <ul className="divide-y divide-border">
                {results.map((match) => {
                  const how = outcome(match);
                  return (
                    <li key={match.id} className={row}>
                      {about(match)}
                      <span className="text-lg font-bold">
                        {match.scoreFor}–{match.scoreAgainst}
                      </span>
                      <Chip tone={how === 'won' ? 'lime' : how === 'lost' ? 'red' : 'grey'}>
                        {t(`result.${how}`)}
                      </Chip>
                      <ButtonLink href={`/coach/results/${match.id}`} variant="outline">
                        {t('coach.results.change')}
                      </ButtonLink>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
