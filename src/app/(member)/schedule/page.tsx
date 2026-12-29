import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { drillLine, sessionTitle } from '@/components/member/session';
import { buttonClass, ButtonLink } from '@/components/ui/button';
import type { IconName } from '@/components/ui/icon-names';
import { Card, Empty, PageHead, Stat } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { addDays, scheduleQuerySchema, type Session, weekStart } from '@/shared';

export const generateMetadata = titled('schedule.title');

const kinds: [Session['type'], IconName][] = [
  ['COURT', 'court'],
  ['GYM', 'pulse'],
  ['MATCH', 'trophy'],
  ['REST', 'heart'],
];

export default async function SchedulePage({ searchParams }: PageProps<'/schedule'>) {
  const actor = await requireRole('MEMBER');
  const wanted = scheduleQuerySchema.safeParse({ day: one((await searchParams).week) });
  const [t, { days, teams, today }] = await Promise.all([
    getTranslations(),
    services().training.schedule(actor, wanted.data?.day),
  ]);
  const [first, last] = [days[0]?.day ?? today, days[6]?.day ?? today];
  const all = days.flatMap((day) => day.sessions);
  const thisWeek = first === weekStart(today);
  return (
    <>
      <PageHead
        trail={[{ label: t('dashboard.title'), href: '/dashboard' }]}
        title={t('schedule.week')}
        here={t('schedule.title')}
        subtitle={
          teams.length
            ? f.dots(
                teams.map((team) => team.name).join(', '),
                t('schedule.weekOf', { from: f.dayMonth(first), to: f.date(last) }),
              )
            : undefined
        }
      >
        {/* A download, so it must not be opened as a page. */}
        {teams.length > 0 && (
          <a href="/schedule/calendar.ics" download className={buttonClass('soft')}>
            {t('schedule.calendar')}
          </a>
        )}
        <ButtonLink href="/dashboard" variant="outline">
          ‹ {t('dashboard.title')}
        </ButtonLink>
      </PageHead>
      {!teams.length ? (
        <Card>
          <Empty icon="calendar" title={t('schedule.noTeam')} text={t('schedule.noTeamText')}>
            <ButtonLink href="/register">{t('home.join.title')}</ButtonLink>
          </Empty>
        </Card>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kinds.map(([type, icon]) => (
              <Stat
                key={type}
                icon={icon}
                tone={type === 'MATCH' ? 'lime' : 'blue'}
                label={t(`schedule.count.${type}`)}
                value={all.filter((session) => session.type === type).length}
              />
            ))}
          </div>
          <nav
            aria-label={t('schedule.week')}
            className="mb-4 flex flex-wrap justify-between gap-3"
          >
            <ButtonLink href={`/schedule?week=${addDays(first, -7)}`} variant="outline">
              ‹ {t('schedule.previousWeek')}
            </ButtonLink>
            {!thisWeek && (
              <ButtonLink href="/schedule" variant="soft">
                {t('schedule.thisWeek')}
              </ButtonLink>
            )}
            <ButtonLink href={`/schedule?week=${addDays(first, 7)}`} variant="outline">
              {t('schedule.nextWeek')} ›
            </ButtonLink>
          </nav>
          <ol className="space-y-4">
            {days.map(({ day, sessions }) => {
              const gym = sessions.filter((session) => session.type === 'GYM');
              const court = sessions.filter((session) => session.type !== 'GYM');
              return (
                <li
                  key={day}
                  className="relative flex flex-col gap-4 rounded-card border border-border bg-white p-3.5 shadow-card focus-within:border-blue hover:border-blue md:flex-row"
                >
                  <Link
                    href={`/schedule/${day}`}
                    aria-label={t('schedule.openDay', { day: f.fullDay(day) })}
                    aria-current={day === today ? 'date' : undefined}
                    className={cx(
                      'flex items-center justify-center gap-2 rounded-xl py-3 font-bold text-white after:absolute after:inset-0 md:w-22 md:shrink-0 md:flex-col md:gap-1',
                      day === today ? 'bg-navy' : 'bg-blue',
                    )}
                  >
                    <span className="text-sm uppercase">{f.shortWeekday(day)}</span>
                    <span className="text-2xl leading-none">{f.dayNumber(day)}</span>
                  </Link>
                  <div className="grow space-y-3 px-1">
                    {court.map((session) => (
                      <div key={session.id}>
                        <p className="text-lg font-bold">{sessionTitle(t, session)}</p>
                        {session.type !== 'REST' && (
                          <p className="text-sm text-ink">
                            {f.dots(
                              f.timeRange(session.startsAt, session.endsAt),
                              session.location,
                            )}
                          </p>
                        )}
                        <p className="max-w-md text-sm text-steel">
                          {session.summary ?? session.drills.map(drillLine).join(', ')}
                        </p>
                      </div>
                    ))}
                    {!court.length && <p className="py-2 text-steel">{t('schedule.nothing')}</p>}
                  </div>
                  <div
                    className={cx(
                      'rounded-xl px-4 py-3 text-sm md:w-[45%] md:shrink-0',
                      gym.length
                        ? 'border border-lime bg-lime-tint'
                        : 'grid place-items-center bg-bg text-slate',
                    )}
                  >
                    {gym.map((session) => (
                      <div key={session.id}>
                        <p className="font-bold">
                          {f.dots(session.title, f.timeRange(session.startsAt, session.endsAt))}
                        </p>
                        <p className="mt-1">{session.drills.map(drillLine).join(' • ')}</p>
                      </div>
                    ))}
                    {!gym.length && t('schedule.noGymShort')}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}
