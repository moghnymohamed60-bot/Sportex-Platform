'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Failure } from '@/components/ui/failure';
import { Checkbox } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { clockOf, minutes, sideBySide } from '@/lib/slots';
import { useAction } from '@/lib/use-action';
import { type SeasonPage, WEEKLY_MOST, type WeeklySession } from '@/shared';
import { WeeklyCourtForm } from './season-forms';
import { TrainingForm, type Draft } from './training-form';

/** The club's week starts on Saturday. */
const DAYS = [6, 0, 1, 2, 3, 4, 5];
const HOUR = 48;
const STEP = 30;
/** What a single click on a free time suggests. */
const USUAL = 90;

type Drag =
  | { kind: 'new'; day: number; anchor: number; at: number }
  | {
      kind: 'move';
      id: string;
      day: number;
      at: number;
      grab: number;
      x: number;
      y: number;
      on: boolean;
    };

/** The week of one team. A click on a free time adds a training, and a training can be dragged. */
export function WeekPlanner({
  team,
  seasonId,
  others,
  places,
}: {
  team: NonNullable<SeasonPage['team']>;
  seasonId: string;
  others: SeasonPage['others'];
  places: SeasonPage['places'];
}) {
  const t = useTranslations('admin.season');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const { week } = team;
  const open = team.status !== 'PUBLISHED';
  const [day, setDay] = useState(week[0]?.weekday ?? 6);
  const [shown, setShown] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragged = useRef(false);
  // A training stays where it was dropped until the page has its new time.
  const [dropped, setDropped] = useState<{
    id: string;
    weekday: number;
    from: string;
    to: string;
  }>();
  const [known, setKnown] = useState(week);
  if (known !== week) {
    setKnown(week);
    setDropped(undefined);
  }

  const all = [...week, ...(shown ? others : [])];
  const first = Math.min(8, ...all.map(({ from }) => Math.floor(minutes(from) / 60)));
  const last = Math.max(22, ...all.map(({ to }) => Math.ceil(minutes(to) / 60)));
  const hours = Array.from({ length: last - first }, (_, index) => first + index);
  const top = (at: number) => ((at - first * 60) / 60) * HOUR;

  const full = week.length >= WEEKLY_MOST;
  const start = (weekday: number, from: number, to: number) =>
    setDraft({ weekday, from: clockOf(from), to: clockOf(to) });

  /** The day and the time under the pointer. */
  const under = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const column = document
      .elementsFromPoint(clientX, clientY)
      .map((element) => element.closest<HTMLElement>('[data-day]'))
      .find(Boolean);
    if (!column) return null;
    const at = first * 60 + ((clientY - column.getBoundingClientRect().top) / HOUR) * 60;
    return { day: Number(column.dataset.day), at };
  };
  const snap = (at: number) => Math.floor(at / STEP) * STEP;
  const lengthOf = (row: WeeklySession) => minutes(row.to) - minutes(row.from);

  const press = (event: ReactPointerEvent) => {
    dragged.current = false;
    if (!open || busy || event.button !== 0 || event.pointerType !== 'mouse') return;
    const point = under(event);
    if (!point) return;
    const id = (event.target as Element).closest<HTMLElement>('[data-own]')?.dataset.own;
    const row = week.find((one) => one.id === id);
    if (row) {
      setDrag({
        kind: 'move',
        id: row.id,
        day: row.weekday,
        at: minutes(row.from),
        grab: point.at - minutes(row.from),
        x: event.clientX,
        y: event.clientY,
        on: false,
      });
    } else if (!full && !(event.target as Element).closest('[data-other]')) {
      event.preventDefault();
      setDrag({ kind: 'new', day: point.day, anchor: snap(point.at), at: snap(point.at) });
    }
  };
  const move = (event: ReactPointerEvent) => {
    if (!drag) return;
    const point = under(event);
    if (!point) return;
    if (drag.kind === 'new') {
      setDrag({ ...drag, at: snap(point.at) });
      return;
    }
    const on = drag.on || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6;
    const row = week.find(({ id }) => id === drag.id);
    if (!on || !row) return;
    dragged.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = Math.round((point.at - drag.grab) / STEP) * STEP;
    setDrag({
      ...drag,
      on,
      day: point.day,
      at: Math.min(Math.max(at, first * 60), last * 60 - lengthOf(row)),
    });
  };
  const release = () => {
    if (!drag) return;
    setDrag(null);
    if (drag.kind === 'new') {
      const from = Math.min(drag.anchor, drag.at);
      const to = drag.anchor === drag.at ? from + USUAL : Math.max(drag.anchor, drag.at) + STEP;
      start(drag.day, from, to);
      return;
    }
    const row = week.find(({ id }) => id === drag.id);
    if (!drag.on || !row) return;
    const from = clockOf(drag.at);
    if (drag.day === row.weekday && from === row.from) return;
    void drop(row, { weekday: drag.day, from, to: clockOf(drag.at + lengthOf(row)) });
  };
  const drop = async (row: WeeklySession, to: { weekday: number; from: string; to: string }) => {
    setDropped({ id: row.id, ...to });
    const { title, type, place } = row;
    const result = await run(() =>
      api('PUT', `admin/weekly/${row.id}/time`, {
        body: { ...to, title, type, facilityId: place?.id },
      }),
    );
    if (!result) {
      setDropped(undefined);
      return;
    }
    toast(t('moved', { day: f.dayName(to.weekday), time: f.hourRange(to.from, to.to) }));
    router.refresh();
  };

  const own = week.map((row) => {
    if (drag?.kind === 'move' && drag.on && drag.id === row.id) {
      const to = clockOf(drag.at + lengthOf(row));
      return { ...row, weekday: drag.day, from: clockOf(drag.at), to };
    }
    return dropped?.id === row.id ? { ...row, ...dropped } : row;
  });
  const selected = week.find(({ id }) => id === editing);
  const close = () => {
    setDraft(null);
    setEditing(null);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-sm text-steel">{t(open ? 'planHint' : 'planFixed')}</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Checkbox
            label={t('showOthers')}
            checked={shown}
            onChange={({ target }) => setShown(target.checked)}
          />
          {open && (
            <Button disabled={full} onClick={() => start(day, 17 * 60, 17 * 60 + USUAL)}>
              + {t('addTime')}
            </Button>
          )}
        </div>
      </div>
      {Boolean(error) && (
        <div className="mb-4">
          <Failure error={error} said />
        </div>
      )}
      {/* A phone shows one day at a time. */}
      <div role="group" aria-label={t('day')} className="mb-3 grid grid-cols-7 gap-1 md:hidden">
        {DAYS.map((one) => {
          const count = week.filter(({ weekday }) => weekday === one).length;
          return (
            <button
              key={one}
              type="button"
              aria-pressed={day === one}
              aria-label={t('dayCount', { day: f.dayName(one), count })}
              onClick={() => setDay(one)}
              className={cx(
                'flex min-h-12 flex-col items-center justify-center rounded-xl border text-xs font-bold',
                day === one ? 'border-navy bg-navy text-white' : 'border-border bg-white',
              )}
            >
              {f.dayName(one).slice(0, 3)}
              <span
                aria-hidden
                className={cx('mt-1 size-1.5 rounded-full', count ? 'bg-blue' : 'bg-transparent')}
              />
            </button>
          );
        })}
      </div>
      <div className="overflow-hidden rounded-xl border border-border">
        <div aria-hidden className="flex border-b border-border bg-bg max-md:hidden">
          <span className="w-16 shrink-0" />
          {DAYS.map((one) => (
            <span
              key={one}
              className="min-w-0 flex-1 border-s border-border py-2 text-center text-xs font-bold text-slate"
            >
              {f.dayName(one)}
            </span>
          ))}
        </div>
        <div
          className={cx('flex select-none', busy && 'opacity-70')}
          onPointerDown={press}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => drag?.kind === 'new' && setDrag(null)}
        >
          <div aria-hidden className="w-16 shrink-0">
            {hours.map((hour) => (
              <div key={hour} className="relative" style={{ height: HOUR }}>
                <span
                  className={cx(
                    'absolute end-2 text-xs whitespace-nowrap text-steel',
                    hour === first ? 'top-0.5' : '-top-2',
                  )}
                >
                  {f.hour(clockOf(hour * 60)).replace(':00', '')}
                </span>
              </div>
            ))}
          </div>
          {DAYS.map((one) => {
            const slots = sideBySide<Shown>([
              ...own
                .filter(({ weekday }) => weekday === one)
                .map((row) => ({ ...row, own: true as const })),
              ...(shown ? others : [])
                .filter(({ weekday }) => weekday === one)
                .map((row) => ({ ...row, own: false as const })),
            ]);
            return (
              // The button above does the same for the keyboard.
              <div
                key={one}
                data-day={one}
                onClick={(event) => {
                  const touch = (event.nativeEvent as PointerEvent).pointerType !== 'mouse';
                  const point = under(event);
                  if (!open || full || !touch || !point) return;
                  if ((event.target as Element).closest('[data-own], [data-other]')) return;
                  const from = snap(point.at);
                  start(one, from, from + USUAL);
                }}
                className={cx(
                  'relative min-w-0 flex-1 border-s border-border',
                  one !== day && 'max-md:hidden',
                  open && !full && 'cursor-cell hover:bg-tint/40',
                )}
                style={{ height: hours.length * HOUR }}
              >
                {hours.slice(1).map((hour) => (
                  <span
                    key={hour}
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 border-t border-border"
                    style={{ top: top(hour * 60) }}
                  />
                ))}
                {drag?.kind === 'new' && drag.day === one && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-1 rounded-lg border-2 border-dashed border-blue bg-tint"
                    style={{
                      top: top(Math.min(drag.anchor, drag.at)),
                      height: ((Math.abs(drag.at - drag.anchor) + STEP) / 60) * HOUR,
                    }}
                  />
                )}
                {slots.map((slot) => {
                  const box = {
                    top: top(minutes(slot.from)) + 1,
                    height: ((minutes(slot.to) - minutes(slot.from)) / 60) * HOUR - 2,
                    insetInlineStart: `calc(${(slot.column / slot.columns) * 100}% + 2px)`,
                    width: `calc(${100 / slot.columns}% - 4px)`,
                  };
                  const time = f.hourRange(slot.from, slot.to);
                  if (!slot.own) {
                    const words = f.dots(slot.team, time, slot.place?.name);
                    return (
                      <div
                        key={slot.id}
                        data-other
                        title={words}
                        className="absolute cursor-default overflow-hidden rounded-lg border border-border bg-bg p-1.5 text-xs leading-4 text-slate"
                        style={box}
                      >
                        <span className="sr-only">{`${f.dayName(one)}: ${words}`}</span>
                        <span aria-hidden>
                          <b className="line-clamp-2 break-words">{slot.team}</b>
                          <span className="block truncate">{slot.place?.name}</span>
                        </span>
                      </div>
                    );
                  }
                  const moving = drag?.kind === 'move' && drag.on && drag.id === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      data-own={slot.id}
                      title={f.dots(slot.title, time, slot.place?.name)}
                      aria-label={f.dots(
                        f.dayName(one),
                        time,
                        slot.title,
                        slot.place?.name,
                        slot.clash && t('clash'),
                      )}
                      onClick={() => {
                        if (!dragged.current) setEditing(slot.id);
                      }}
                      className={cx(
                        'absolute overflow-hidden rounded-lg p-1.5 text-start text-xs leading-4',
                        slot.clash
                          ? 'border-2 border-red bg-red-tint text-red'
                          : slot.type === 'GYM'
                            ? 'bg-navy text-white'
                            : 'bg-blue text-white',
                        open && 'md:cursor-grab!',
                        moving && 'z-10 opacity-90 shadow-dialog',
                      )}
                      style={box}
                    >
                      <span className="flex items-center gap-1 font-bold">
                        {slot.clash && <Icon name="alert" className="size-3.5 shrink-0" />}
                        <span className="truncate">
                          {slot.columns > 1 ? f.hour(slot.from) : time}
                        </span>
                      </span>
                      <span className="block truncate font-semibold">{slot.title}</span>
                      <span className="block truncate">{slot.place?.name}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs">
        {(
          [
            ['court', 'bg-blue'],
            ['gym', 'bg-navy'],
            ['clash', 'border-2 border-red bg-red-tint'],
            ['other', 'border border-border bg-bg'],
          ] as const
        ).map(([key, look]) => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden className={cx('size-4 rounded', look)} />
            {t(`key.${key}`)}
          </li>
        ))}
      </ul>
      {full && open && (
        <div className="mt-3">
          <Notice>{t('weekFull', { count: WEEKLY_MOST })}</Notice>
        </div>
      )}
      {(draft ?? selected) && (
        <Dialog
          title={
            draft
              ? t('addTitle', { team: team.name })
              : t(open ? 'editTitle' : 'courtOne', { title: selected?.title ?? '' })
          }
          onClose={close}
        >
          <div className="mt-4">
            {selected && !open ? (
              <WeeklyCourtForm weekly={selected} places={places} close={close} />
            ) : (
              <TrainingForm
                key={selected?.id}
                draft={draft}
                weekly={selected}
                team={team}
                seasonId={seasonId}
                others={others}
                places={places}
                close={close}
              />
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}

type Shown = (WeeklySession & { own: true }) | (SeasonPage['others'][number] & { own: false });
