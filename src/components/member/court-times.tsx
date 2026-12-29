'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import type { CourtTimes } from '@/shared';

/** One day and any free hours of it. */
export function TimesPicker({ court, days }: Pick<CourtTimes, 'court' | 'days'>) {
  const t = useTranslations();
  const [chosenDay, setDay] = useState<string>();
  const [chosen, setChosen] = useState<string[]>([]);
  const day =
    days.find((one) => one.day === chosenDay) ??
    days.find((one) => one.slots.some((slot) => slot.free)) ??
    days[0];
  const hours = (day?.slots ?? [])
    .filter((slot) => slot.free && chosen.includes(slot.startsAt))
    .map((slot) => slot.startsAt);
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  return (
    <div className="space-y-6">
      <div role="group" aria-labelledby="day">
        <h2 id="day" className="mb-3 text-lg font-bold">
          {t('book.day')}
        </h2>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {days.map((one) => {
            const on = one.day === day?.day;
            return (
              <button
                key={one.day}
                type="button"
                aria-pressed={on}
                aria-label={f.fullDay(one.day)}
                onClick={() => {
                  setDay(one.day);
                  // One booking is for one day.
                  setChosen([]);
                }}
                className={cx(
                  'min-h-15 rounded-xl border text-center leading-tight',
                  on ? 'border-blue bg-blue text-white' : 'border-border bg-bg hover:border-blue',
                )}
              >
                <span className="block text-xs">{f.shortWeekday(one.day)}</span>
                <span className="block font-bold">{f.dayMonth(one.day)}</span>
              </button>
            );
          })}
        </div>
      </div>
      {day && (
        <div role="group" aria-labelledby="times">
          <h2 id="times" className="mb-3 text-lg font-bold">
            {t('book.times', { day: f.shortDay(day.day) })}
          </h2>
          {!day.slots.some((slot) => slot.free) && (
            <p className="mb-3 text-sm text-steel">{t('book.dayFull')}</p>
          )}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {day.slots.map(({ startsAt, free }) => {
              const on = hours.includes(startsAt);
              return (
                <button
                  key={startsAt}
                  type="button"
                  aria-pressed={on}
                  disabled={!free}
                  onClick={() =>
                    setChosen(on ? hours.filter((hour) => hour !== startsAt) : [...hours, startsAt])
                  }
                  className={cx(
                    'min-h-16 rounded-xl border text-center leading-tight',
                    !free && 'border-border bg-border/60 text-slate line-through',
                    free && !on && 'border-lime-dark/30 bg-lime-tint hover:border-blue',
                    on && 'border-blue bg-blue text-white',
                  )}
                >
                  <span className="block font-bold">{f.time(startsAt)}</span>
                  <span className="block text-xs">
                    {t(`book.${!free ? 'booked' : on ? 'selected' : 'available'}`)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-steel">{t('book.hint')}</p>
        </div>
      )}
      <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-wrap items-center gap-3 rounded-b-card border-t border-border bg-white px-5 py-4 sm:-mx-6 sm:-mb-6 sm:px-6">
        <p className="grow" role="status">
          <span className="block font-bold">
            {hours.length
              ? f.dots(
                  t('common.hours', { count: hours.length }),
                  money(court.pricePiastres * hours.length),
                )
              : t('book.none')}
          </span>
          <span className="block text-sm text-steel">
            {hours.length ? f.hourRanges(hours) : t('book.noneText')}
          </span>
        </p>
        {hours.length ? (
          <ButtonLink
            size="lg"
            href={`/book/checkout?${new URLSearchParams({ court: court.id, hours: hours.join() })}`}
          >
            {t('book.review')}
          </ButtonLink>
        ) : (
          <Button size="lg" disabled>
            {t('book.review')}
          </Button>
        )}
      </div>
    </div>
  );
}
