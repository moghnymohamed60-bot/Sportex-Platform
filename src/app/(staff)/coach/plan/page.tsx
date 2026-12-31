import { getTranslations } from 'next-intl/server';
import { CoachTeams, NoTeam } from '@/components/coach/parts';
import { drillLine, sessionTitle, sessionTone } from '@/components/member/session';
import { ButtonLink } from '@/components/ui/button';
import { PageHead, Chip } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { addDays, coachPlanQuerySchema, weekStart } from '@/shared';

export const generateMetadata = titled('coach.plan.title');

export default async function PlanPage({ searchParams }: PageProps<'/coach/plan'>) {
  const actor = await requireRole('COACH');
  const query = await searchParams;
  const wanted = idOf(query.team);
  const day = coachPlanQuerySchema.safeParse({ day: one(query.day) }).data?.day;
  const [t, plan] = await Promise.all([
    getTranslations(),
    services().plans.plan(actor, wanted, day),
  ]);
  const { days, team, teams, today, now } = plan;
  const first = days[0]?.day ?? today;
  const last = addDays(first, 6);
  const link = (to: string) =>
    `/coach/plan?${new URLSearchParams({ ...(wanted && { team: wanted }), day: to })}`;
  const add = (to?: string) =>
    `/coach/plan/new?${new URLSearchParams({
      ...(team && { team: team.id }),
      ...(to && { day: to }),
    })}`;
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        title={t('coach.plan.title')}
        subtitle={f.dots(
          team?.name,
          t('coach.plan.subtitle', { from: f.dayMonth(first), to: f.date(last) }),
        )}
      >
        {team && (
          <ButtonLink href={`/coach/season?team=${team.id}`} variant="outline">
            {t('coach.season.open')}
          </ButtonLink>
        )}
        {team && <ButtonLink href={add()}>+ {t('coach.plan.add')}</ButtonLink>}
      </PageHead>
      <CoachTeams teams={teams} current={team?.id} base="/coach/plan" />
      {!team ? (
        <NoTeam />
      ) : (
        <>
          <nav
            aria-label={t('coach.plan.title')}
            className="mb-4 flex flex-wrap justify-between gap-3"
          >
            <ButtonLink href={link(addDays(first, -7))} variant="outline">
              ‹ {t('coach.plan.previous')}
            </ButtonLink>
            {first !== weekStart(today) && (
              <ButtonLink href={link(today)} variant="soft">
                {t('coach.home.week')}
              </ButtonLink>
            )}
            <ButtonLink href={link(addDays(first, 7))} variant="outline">
              {t('coach.plan.next')} ›
            </ButtonLink>
          </nav>
          <ol className="space-y-4">
            {days.map(({ day: date, sessions }) => (
              <li
                key={date}
                className="flex flex-col gap-4 rounded-card border border-border bg-white p-3.5 shadow-card md:flex-row"
              >
                <p
                  aria-current={date === today ? 'date' : undefined}
                  className={cx(
                    'flex items-center justify-center gap-2 rounded-xl py-3 font-bold text-white md:w-22 md:shrink-0 md:flex-col md:gap-1',
                    date === today ? 'bg-navy' : 'bg-blue',
                  )}
                >
                  <span className="text-sm uppercase">{f.shortWeekday(date)}</span>
                  <span className="text-2xl leading-none">{f.dayNumber(date)}</span>
                </p>
                <div className="grow divide-y divide-border px-1">
                  {sessions.map((session) => {
                    const upcoming = session.startsAt > now;
                    return (
                      <div
                        key={session.id}
                        className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-48 grow">
                          <p className="flex flex-wrap items-center gap-2 text-lg font-bold">
                            {sessionTitle(t, session)}
                            <Chip tone={sessionTone[session.type]}>
                              {t(`coach.type.${session.type}`)}
                            </Chip>
                          </p>
                          {session.type !== 'REST' && (
                            <p className="text-sm text-ink">
                              {f.dots(
                                f.timeRange(session.startsAt, session.endsAt),
                                session.location,
                              )}
                            </p>
                          )}
                          <p className="text-sm text-steel">
                            {session.drills.map(drillLine).join(', ') || session.summary}
                          </p>
                          {session.note && (
                            <p className="text-sm">{t('session.note', { note: session.note })}</p>
                          )}
                        </div>
                        {session.type !== 'REST' && date <= today && (
                          <ButtonLink
                            href={`/coach/attendance?team=${team.id}&session=${session.id}`}
                            variant="soft"
                            aria-label={t('coach.plan.take', { title: session.title })}
                          >
                            {t('coach.plan.attendance')}
                          </ButtonLink>
                        )}
                        {upcoming && (
                          <ButtonLink
                            href={`/coach/plan/${session.id}`}
                            variant="outline"
                            aria-label={t('coach.plan.open', { title: session.title })}
                          >
                            {t('coach.plan.edit')}
                          </ButtonLink>
                        )}
                      </div>
                    );
                  })}
                  {!sessions.length && (
                    <div className="flex min-h-14 items-center justify-between gap-3">
                      <p className="text-steel">{t('coach.plan.empty')}</p>
                      {date >= today && (
                        <ButtonLink
                          href={add(date)}
                          variant="quiet"
                          aria-label={`${t('coach.plan.add')}, ${f.fullDay(date)}`}
                        >
                          + {t('coach.plan.add')}
                        </ButtonLink>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
