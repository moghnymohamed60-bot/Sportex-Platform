import { getTranslations } from 'next-intl/server';
import { Clearance, CoachTeams, NoTeam } from '@/components/coach/parts';
import { sessionTitle } from '@/components/member/session';
import { ButtonLink } from '@/components/ui/button';
import {
  Card,
  Chip,
  Empty,
  Notice,
  PageHead,
  Section,
  Table,
  TimeTile,
} from '@/components/ui/parts';
import * as f from '@/lib/format';
import { ordinal, signed } from '@/lib/ordinal';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('coach.squad.title');
const SHOWN = 8;

export default async function SquadPage({ searchParams }: PageProps<'/coach/squad'>) {
  const actor = await requireRole('COACH');
  const wanted = idOf((await searchParams).team);
  const [t, squad] = await Promise.all([
    getTranslations(),
    services().players.squad(actor, wanted),
  ]);
  const { team, players, league } = squad;
  const query = wanted ? `?team=${wanted}` : '';
  const percent = (value: number | null) => (value === null ? t('dashboard.none') : `${value}%`);
  const held = players.filter(({ status }) => status === 'MEDICAL_HOLD');
  const best = players
    .toSorted((a, b) => b.points - a.points || (b.averageRating ?? 0) - (a.averageRating ?? 0))
    .slice(0, SHOWN);
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        title={t('coach.squad.title')}
        subtitle={team && t('coach.squad.subtitle', { team: team.name, coach: squad.coach })}
      >
        <ButtonLink href={`/coach/standings${query}`} variant="outline">
          {t('coach.nav.standings')}
        </ButtonLink>
        <ButtonLink href={`/coach/plan${query}`}>{t('coach.squad.edit')}</ButtonLink>
      </PageHead>
      <CoachTeams teams={squad.teams} current={team?.id} base="/coach/squad" />
      {!team ? (
        <NoTeam />
      ) : (
        <>
          <section className="on-navy grid items-center gap-6 rounded-[20px] border-b-[6px] border-lime bg-navy p-6 text-white lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-2xl font-bold">{t('coach.squad.squad', { team: team.name })}</h2>
              <p className="mb-3 text-sm text-mist">
                {f.dots(
                  t('dashboard.coach', { name: squad.coach }),
                  t('coach.players', { count: players.length }),
                  t('dashboard.season', { season: team.season }),
                )}
              </p>
              {league && (
                <Chip tone="lime">
                  {t('standings.placePoints', {
                    place: ordinal(t, league.position),
                    points: t('standings.pts', { count: league.points }),
                  })}
                </Chip>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ['attendance', percent(squad.attendancePercent)],
                  ['sessions', squad.sessions],
                  ['rating', percent(squad.averageRating)],
                  [
                    'change',
                    squad.attendanceChange === null
                      ? t('dashboard.none')
                      : `${signed(squad.attendanceChange)}%`,
                  ],
                ] as const
              ).map(([key, value]) => (
                <div
                  key={key}
                  className="flex flex-col-reverse justify-end rounded-xl bg-navy-soft px-2 py-4 text-center"
                >
                  <dt className="text-xs text-mist">{t(`coach.squad.${key}`)}</dt>
                  <dd className="text-2xl font-bold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <div className="mt-8 grid gap-5 lg:grid-cols-2 [&>section]:mt-0">
            <Section title={t('coach.squad.upcoming')}>
              <Card>
                {squad.upNext.length ? (
                  <ul className="space-y-4">
                    {squad.upNext.map((session) => (
                      <li key={session.id} className="flex flex-wrap items-center gap-4">
                        <TimeTile at={session.startsAt} />
                        <div className="min-w-32 grow">
                          <p className="font-bold">{sessionTitle(t, session)}</p>
                          <p className="text-xs text-steel">
                            {f.dots(session.location, f.shortDay(session.startsAt))}
                          </p>
                        </div>
                        <ButtonLink href={`/coach/plan/${session.id}`} variant="outline">
                          {t('coach.squad.open')}
                        </ButtonLink>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty
                    icon="calendar"
                    title={t('coach.home.nothing')}
                    text={t('coach.home.nothingText')}
                  />
                )}
              </Card>
            </Section>
            <Section title={t('coach.squad.status')}>
              <Card>
                <dl className="mb-4 grid grid-cols-2 gap-3">
                  {(
                    [
                      ['cleared', `${players.length - held.length} / ${players.length}`],
                      ['average', percent(squad.attendancePercent)],
                      ['averageRating', percent(squad.averageRating)],
                      ['matches', squad.matches],
                    ] as const
                  ).map(([key, value]) => (
                    <div
                      key={key}
                      className="flex flex-col-reverse justify-end rounded-xl bg-bg px-2 py-4 text-center"
                    >
                      <dt className="text-xs text-slate">{t(`coach.squad.${key}`)}</dt>
                      <dd className="text-xl font-bold text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <Notice tone={held.length ? 'red' : 'lime'}>
                  {held.length
                    ? t('coach.squad.hold', { names: held.map(({ name }) => name).join(', ') })
                    : t('coach.home.noHold')}
                </Notice>
              </Card>
            </Section>
          </div>
          <Section
            title={t('coach.squad.performance')}
            aside={
              <ButtonLink href={`/coach/players${query}`} variant="outline">
                {t('coach.squad.all', { count: players.length })}
              </ButtonLink>
            }
          >
            <Card>
              <p className="mb-3 text-sm text-steel">{t('coach.squad.performanceNote')}</p>
              <Table
                label={t('coach.squad.performance')}
                head={[
                  '#',
                  ...(
                    ['player', 'position', 'attendance', 'avg', 'points', 'assists'] as const
                  ).map((key) => t(`coach.roster.${key}`)),
                  t('coach.roster.clearance'),
                  <span key="edit" className="sr-only">
                    {t('common.edit')}
                  </span>,
                ]}
              >
                {best.map((player, index) => (
                  <tr key={player.id}>
                    <td className="font-semibold">{index + 1}</td>
                    <td className="font-bold">{player.name}</td>
                    <td className="text-steel">{player.position}</td>
                    <td>{percent(player.attendancePercent)}</td>
                    <td className="font-bold">{percent(player.averageRating)}</td>
                    <td>{player.points}</td>
                    <td>{player.assists}</td>
                    <td>
                      <Clearance status={player.status} />
                    </td>
                    <td className="text-end">
                      <ButtonLink
                        href={`/coach/players/${player.id}`}
                        variant="outline"
                        aria-label={t('coach.roster.editOne', { name: player.name })}
                      >
                        {t('coach.squad.edit1')}
                      </ButtonLink>
                    </td>
                  </tr>
                ))}
              </Table>
            </Card>
          </Section>
        </>
      )}
    </>
  );
}
