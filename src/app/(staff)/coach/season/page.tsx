import { getTranslations } from 'next-intl/server';
import { CoachTeams, NoTeam } from '@/components/coach/parts';
import { SeasonForm } from '@/components/coach/season-form';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('coach.season.title');

export default async function CoachSeasonPage({ searchParams }: PageProps<'/coach/season'>) {
  const actor = await requireRole('COACH');
  const wanted = idOf((await searchParams).team);
  const [all, t, page] = await Promise.all([
    getTranslations(),
    getTranslations('coach.season'),
    services().seasons.forCoach(actor, wanted),
  ]);
  const { team, season, status, week, clashes } = page;
  return (
    <>
      <PageHead
        trail={[
          { label: all('coach.role'), href: '/coach' },
          { label: all('coach.nav.plan'), href: '/coach/plan' },
        ]}
        title={t('title')}
        subtitle={t('subtitle')}
      />
      <CoachTeams teams={page.teams} current={team?.id} base="/coach/season" />
      {!team ? (
        <NoTeam />
      ) : !season ? (
        <Card>
          <Empty icon="calendar" title={t('none')} text={t('noneText')} />
        </Card>
      ) : (
        <div className="space-y-5">
          <Card
            title={t('dates', {
              name: season.name,
              from: f.date(season.startsOn),
              to: f.date(season.endsOn),
            })}
            aside={<Chip>{all(`admin.season.status.${status}`)}</Chip>}
          >
            <div className="space-y-3 text-sm">
              {season.breaks.length > 0 && (
                <p>
                  {t('breaks', {
                    list: season.breaks
                      .map(
                        ({ name, startsOn, endsOn }) =>
                          `${name} (${f.dayMonth(startsOn)} – ${f.dayMonth(endsOn)})`,
                      )
                      .join(', '),
                  })}
                </p>
              )}
              {clashes.map((clash, index) => (
                <Notice key={index} tone="amber">
                  {t('clash', {
                    name: clash.name,
                    day: f.dayName(clash.weekday),
                    from: f.hour(clash.from),
                    to: f.hour(clash.to),
                    team: clash.rows.find((row) => row.team.id !== team.id)?.team.name ?? team.name,
                  })}
                </Notice>
              ))}
            </div>
          </Card>
          {status === 'PUBLISHED' ? (
            <Card title={t('week')}>
              <ul className="mb-5 divide-y divide-border text-sm">
                {week.map((row) => (
                  <li key={row.id} className="py-3 first:pt-0">
                    <p className="font-bold">{row.title}</p>
                    <p className="text-steel">
                      {f.dots(
                        f.dayName(row.weekday),
                        f.hourRange(row.from, row.to),
                        row.place?.name,
                      )}
                    </p>
                  </li>
                ))}
              </ul>
              <Notice>{t('published')}</Notice>
              <ButtonLink href={`/coach/plan?team=${team.id}`} className="mt-4">
                {t('toPlan')}
              </ButtonLink>
            </Card>
          ) : (
            <SeasonForm
              key={`${team.id}${season.id}`}
              teamId={team.id}
              seasonId={season.id}
              week={week}
              places={page.places}
            />
          )}
        </div>
      )}
    </>
  );
}
