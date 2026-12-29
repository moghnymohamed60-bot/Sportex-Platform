import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { sessionTitle } from '@/components/member/session';
import { ButtonLink } from '@/components/ui/button';
import { Card, PageHead } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { addDays, scheduleQuerySchema } from '@/shared';

export const generateMetadata = titled('schedule.title');

export default async function DayPage({ params }: PageProps<'/schedule/[day]'>) {
  const actor = await requireRole('MEMBER');
  const wanted = scheduleQuerySchema.safeParse(await params);
  const day = wanted.data?.day;
  if (!day) notFound();
  const [t, { days }] = await Promise.all([
    getTranslations(),
    services().training.schedule(actor, day),
  ]);
  const sessions = days.find((entry) => entry.day === day)?.sessions ?? [];
  const [yesterday, tomorrow] = [addDays(day, -1), addDays(day, 1)];
  const training = sessions.some((session) => session.type === 'COURT');
  return (
    <>
      <PageHead
        trail={[
          { label: t('dashboard.title'), href: '/dashboard' },
          { label: t('schedule.title'), href: '/schedule' },
        ]}
        title={f.fullDay(day)}
      >
        <ButtonLink href={`/schedule?week=${day}`} variant="outline">
          ‹ {t('schedule.fullWeek')}
        </ButtonLink>
      </PageHead>
      <div className="grid gap-4 lg:grid-cols-2">
        {sessions.map((session) => (
          <section
            key={session.id}
            aria-labelledby={session.id}
            className={cx(
              'rounded-card border border-t-8 border-border bg-white p-5 shadow-card sm:p-7',
              session.type === 'GYM' ? 'border-t-lime' : 'border-t-blue',
            )}
          >
            <h2 id={session.id} className="text-xl font-bold">
              {sessionTitle(t, session)}
            </h2>
            {session.type !== 'REST' && (
              <p className="mt-1 text-sm text-ink">
                {f.dots(f.timeRange(session.startsAt, session.endsAt), session.location)}
              </p>
            )}
            {session.summary && <p className="mt-1 text-sm text-steel">{session.summary}</p>}
            {session.drills.length > 0 && (
              <>
                <h3 className="mt-5 mb-2 font-bold">
                  {t(session.type === 'GYM' ? 'schedule.moves' : 'schedule.plan')}
                </h3>
                <ol className="space-y-2.5">
                  {session.drills.map((drill, index) => (
                    <li
                      key={index}
                      className="flex min-h-13 items-center gap-3 rounded-xl bg-bg px-4 py-2 text-sm"
                    >
                      {session.type !== 'GYM' && (
                        <span className="w-13 shrink-0 font-semibold">
                          {drill.time ?? t('schedule.after')}
                        </span>
                      )}
                      <span className="grow">{drill.name}</span>
                      {drill.sets && <span className="font-bold">{drill.sets}</span>}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
        ))}
        {(!sessions.length || (sessions.length === 1 && training)) && (
          <Card className="grid min-h-56 place-items-center">
            <p className="text-slate">
              {t(sessions.length ? 'schedule.noGym' : 'schedule.nothing')}
            </p>
          </Card>
        )}
      </div>
      <nav aria-label={t('schedule.title')} className="mt-6 flex justify-between gap-3">
        <ButtonLink
          href={`/schedule/${yesterday}`}
          variant="outline"
          className="min-w-36"
          aria-label={t('schedule.previous', { day: f.weekday(yesterday) })}
        >
          ‹ {f.shortWeekday(yesterday)}
        </ButtonLink>
        <ButtonLink
          href={`/schedule/${tomorrow}`}
          className="min-w-36"
          aria-label={t('schedule.next', { day: f.weekday(tomorrow) })}
        >
          {f.shortWeekday(tomorrow)} ›
        </ButtonLink>
      </nav>
    </>
  );
}
