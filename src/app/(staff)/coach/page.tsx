import { getTranslations } from 'next-intl/server';
import { CoachTeams, NoTeam } from '@/components/coach/parts';
import { drillLine } from '@/components/member/session';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead, Stat } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { ordinal } from '@/lib/ordinal';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('coach.nav.home');

export default async function CoachHomePage({ searchParams }: PageProps<'/coach'>) {
  const actor = await requireRole('COACH');
  const team = idOf((await searchParams).team);
  const { plans, equipment } = services();
  const [t, home, { requests }] = await Promise.all([
    getTranslations(),
    plans.home(actor, team),
    equipment.forCoach(actor),
  ]);
  const { onHold, nextSession, nextMatch, toRecord, league, today } = home;
  const waiting = requests.filter(({ status }) => status === 'WAITING');
  const query = team ? `?team=${team}` : '';
  const isToday = nextSession && f.clubDay(nextSession.startsAt) === today;
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        here={t('coach.nav.home')}
        title={t('coach.home.welcome', { name: f.firstName(home.coach) })}
        subtitle={f.dots(home.team?.name, f.longDay(today))}
      />
      <CoachTeams teams={home.teams} current={home.team?.id} base="/coach" />
      {!home.team ? (
        <NoTeam />
      ) : (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              icon="users"
              label={t('coach.home.players')}
              value={home.players}
              hint={home.team.name}
              href={`/coach/players${query}`}
            />
            <Stat
              icon="check"
              label={t('coach.home.attendance')}
              value={
                home.attendancePercent === null ? t('dashboard.none') : `${home.attendancePercent}%`
              }
              hint={home.attendancePercent === null ? t('coach.home.noRate') : t('coach.home.rate')}
              href={`/coach/attendance${query}`}
            />
            <Stat
              icon="heart"
              tone={onHold.length ? 'red' : 'lime'}
              label={t('coach.home.hold')}
              value={onHold.length}
              hint={t(onHold.length ? 'coach.home.notClearedHint' : 'coach.home.all')}
              href={`/coach/squad${query}`}
            />
            <Stat
              icon="trophy"
              tone="lime"
              label={t('coach.home.nextMatch')}
              value={nextMatch ? f.dayMonth(nextMatch.startsAt) : t('dashboard.none')}
              hint={
                nextMatch
                  ? f.dots(
                      t('session.versus', { opponent: nextMatch.opponent }),
                      f.time(nextMatch.startsAt),
                    )
                  : t('coach.home.noMatch')
              }
              href={`/coach/results${query}`}
            />
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[1.8fr_1fr]">
            <Card
              title={t(isToday ? 'coach.home.today' : 'coach.home.later')}
              note={
                nextSession &&
                f.dots(
                  nextSession.title,
                  !isToday && f.shortDay(nextSession.startsAt),
                  f.timeRange(nextSession.startsAt, nextSession.endsAt),
                  nextSession.location,
                )
              }
            >
              {!nextSession ? (
                <Empty
                  icon="calendar"
                  title={t('coach.home.nothing')}
                  text={t('coach.home.nothingText')}
                />
              ) : nextSession.drills.length ? (
                <ol className="space-y-3">
                  {nextSession.drills.map((drill, index) => (
                    <li
                      key={index}
                      className="flex min-h-13 items-center gap-3 rounded-xl bg-bg p-3"
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue text-xs font-bold text-white">
                        {index + 1}
                      </span>
                      {drillLine(drill)}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="rounded-xl bg-bg p-4 text-slate">{t('coach.home.noDrills')}</p>
              )}
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <ButtonLink href={`/coach/attendance${query}`} size="lg">
                  {t('coach.attendance.title')}
                </ButtonLink>
                <ButtonLink href={`/coach/plan/new${query}`} variant="outline" size="lg">
                  {t('coach.home.create')}
                </ButtonLink>
                <ButtonLink href="/coach/injury" variant="danger-outline" size="lg">
                  {t('coach.home.report')}
                </ButtonLink>
              </div>
            </Card>
            <Card title={t('coach.home.updates')}>
              <dl className="space-y-5 text-sm [&_dd]:text-steel [&_dt]:font-bold">
                {toRecord && nextMatch?.id !== toRecord.id && (
                  <div>
                    <dt>{t('coach.nav.results')}</dt>
                    <dd>
                      <ButtonLink
                        href={`/coach/results/${toRecord.id}`}
                        variant="soft"
                        className="mt-2"
                      >
                        {t('coach.home.recordOther', { date: f.shortDay(toRecord.startsAt) })}
                      </ButtonLink>
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{t('coach.home.hold')}</dt>
                  {onHold.length ? (
                    onHold.map(({ playerId, name, since }) => (
                      <dd key={playerId}>
                        {t('coach.home.notCleared', { name })}{' '}
                        {t('coach.home.since', { date: f.dayMonth(since) })}
                      </dd>
                    ))
                  ) : (
                    <dd>{t('coach.home.noHold')}</dd>
                  )}
                </div>
                <div>
                  <dt>{t('coach.home.equipment')}</dt>
                  <dd>
                    {waiting.length
                      ? t('coach.home.waiting', {
                          items: waiting.map(({ item }) => item).join(', '),
                        })
                      : t('coach.home.noWaiting')}
                  </dd>
                </div>
                <div>
                  <dt>{t('coach.home.schedule')}</dt>
                  <dd>
                    {nextMatch
                      ? t('coach.home.matchOn', {
                          opponent: nextMatch.opponent,
                          date: f.shortDay(nextMatch.startsAt),
                        })
                      : t('coach.home.noMatch')}
                  </dd>
                </div>
                {league && (
                  <div>
                    <dt>{t('coach.home.league')}</dt>
                    <dd>
                      {f.dots(
                        t('coach.home.place', {
                          place: ordinal(t, league.position),
                          count: league.of,
                        }),
                        t('standings.pts', { count: league.points }),
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
