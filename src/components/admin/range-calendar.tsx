'use client';
import { useTranslations } from 'next-intl';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { addDays } from '@/shared';

interface Range {
  startsOn: string;
  endsOn: string;
}
const within = (day: string, { startsOn, endsOn }: Range) =>
  Boolean(startsOn) && day >= startsOn && day <= (endsOn || startsOn);

/** One month to choose a first and a last day in. The arrow keys move between the days. */
export function RangeCalendar({
  label,
  today,
  season,
  breaks,
  onPick,
}: {
  label: string;
  today: string;
  season: Range;
  breaks: Range[];
  onPick: (day: string) => void;
}) {
  const t = useTranslations('admin.season');
  const [focus, setFocus] = useState(season.startsOn || today);
  const grid = useRef<HTMLDivElement>(null);
  const month = focus.slice(0, 7);
  const first = `${month}-01`;
  const gap = (new Date(`${first}T00:00:00Z`).getUTCDay() + 1) % 7;
  const days: string[] = [];
  for (let day = first; day.startsWith(month); day = addDays(day, 1)) days.push(day);
  const turn = (by: -1 | 1) =>
    setFocus(`${addDays(first, by < 0 ? -1 : days.length).slice(0, 7)}-01`);
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = addDays(focus, by);
    setFocus(next);
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLButtonElement>(`[data-on="${next}"]`)?.focus(),
    );
  };
  const arrow = 'grid size-11 place-items-center rounded-xl border border-border hover:border-blue';
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="mb-2 text-sm font-semibold" role="status">
        {label}
      </p>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label={t('before')} className={arrow} onClick={() => turn(-1)}>
          <Icon name="chevron" className="size-5 rotate-180" />
        </button>
        <p className="font-bold" aria-live="polite">
          {f.monthYear(month)}
        </p>
        <button type="button" aria-label={t('after')} className={arrow} onClick={() => turn(1)}>
          <Icon name="chevron" className="size-5" />
        </button>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs text-steel">
        {[6, 0, 1, 2, 3, 4, 5].map((day) => (
          <span key={day}>{f.dayName(day).slice(0, 3)}</span>
        ))}
      </div>
      <div ref={grid} role="group" aria-label={label} className="grid grid-cols-7" onKeyDown={keys}>
        {days.map((day, index) => {
          const pause = breaks.some((one) => within(day, one));
          const edge = day === season.startsOn || day === season.endsOn;
          const inside = within(day, season);
          return (
            <button
              key={day}
              type="button"
              data-on={day}
              tabIndex={day === focus ? 0 : -1}
              aria-pressed={inside}
              aria-label={f.dots(f.fullDay(day), pause && t('legend.BREAK'))}
              style={index ? undefined : { gridColumnStart: gap + 1 }}
              onClick={() => {
                setFocus(day);
                onPick(day);
              }}
              className={cx(
                'min-h-11 text-sm font-semibold',
                pause
                  ? 'bg-amber-tint text-amber'
                  : edge
                    ? 'bg-blue text-white'
                    : inside
                      ? 'bg-tint'
                      : 'rounded-lg hover:bg-bg',
              )}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
