'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useOptimistic, useTransition } from 'react';
import { Failure } from '@/components/ui/failure';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/parts';
import { api } from '@/lib/api';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { dayOfPlan } from '@/lib/recovery';
import { useAction } from '@/lib/use-action';
import { nextDone, type RecoveryPlan } from '@/shared';

/** What the doctor wants done today. Every press counts one more time. */
export function Tasks({
  plan: { id, startsOn, sections, done: saved },
  today,
}: {
  plan: Pick<RecoveryPlan, 'id' | 'startsOn' | 'sections' | 'done'>;
  today: string;
}) {
  const t = useTranslations('recovery');
  const router = useRouter();
  const { run, busy, error } = useAction();
  const [, start] = useTransition();
  const [done, show] = useOptimistic(saved, (was, change: { index: number; done: number }) =>
    was.map((value, index) => (index === change.index ? change.done : value)),
  );
  const { treatment } = sections;
  const complete = treatment.filter(
    (task, index) => (done[index] ?? 0) >= (task.timesPerDay ?? 1),
  ).length;
  return (
    <Card
      title={t('today', { date: f.shortDay(today) })}
      aside={
        <p role="status" className="font-bold text-ink">
          {t('done', { done: complete, total: treatment.length })}
        </p>
      }
    >
      <div aria-hidden className="mb-3 h-2 overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-blue transition-[width]"
          style={{ width: `${(complete / Math.max(1, treatment.length)) * 100}%` }}
        />
      </div>
      <ul className="divide-y divide-border">
        {treatment.map((task, index) => {
          const count = task.timesPerDay ?? 1;
          const times = done[index] ?? 0;
          const locked = Boolean(task.unlocksOn && task.unlocksOn > today);
          const full = times >= count;
          const note =
            locked && task.unlocksOn
              ? t('unlocks', {
                  day: dayOfPlan(startsOn, task.unlocksOn),
                  date: f.dayMonth(task.unlocksOn),
                })
              : f.dots(task.note, count > 1 && t('times', { count, done: times }));
          return (
            <li key={index}>
              <button
                type="button"
                role="checkbox"
                aria-checked={full ? true : times > 0 ? 'mixed' : false}
                disabled={locked}
                aria-busy={busy || undefined}
                className="flex min-h-14 w-full items-center gap-4 rounded-lg py-3 text-start"
                onClick={() =>
                  start(async () => {
                    const next = nextDone(task, times);
                    show({ index, done: next });
                    await run(() =>
                      api('PUT', `recovery/plans/${id}/tasks/${index}`, { body: { done: next } }),
                    );
                    router.refresh();
                  })
                }
              >
                <span
                  className={cx(
                    'grid size-7 shrink-0 place-items-center rounded-lg border-2',
                    full
                      ? 'border-blue bg-blue text-white'
                      : locked
                        ? 'border-border bg-bg text-steel'
                        : times > 0
                          ? 'border-blue bg-tint text-xs font-bold text-ink'
                          : 'border-steel bg-white',
                  )}
                >
                  {locked ? (
                    <Icon name="lock" className="size-4" />
                  ) : full ? (
                    <Icon name="check" className="size-5" />
                  ) : (
                    times > 0 && times
                  )}
                </span>
                <span>
                  <span className={cx('block font-semibold', locked && 'text-steel')}>
                    {task.title}
                  </span>
                  {note && <span className="block text-xs text-steel">{note}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Failure error={error} />
    </Card>
  );
}
