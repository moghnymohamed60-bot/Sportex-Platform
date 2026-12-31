'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Failure } from '@/components/ui/failure';
import { Select, TextArea } from '@/components/ui/field';
import { Card, Success } from '@/components/ui/parts';
import { ButtonLink } from '@/components/ui/button';
import { api } from '@/lib/api';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import {
  type AttendanceMark,
  attendanceMarks,
  type AttendanceSaved,
  type CoachAttendance,
} from '@/shared';

type Player = CoachAttendance['players'][number];

export function AttendanceForm({
  teamId,
  sessions,
  session,
  players,
}: {
  teamId: string;
  sessions: CoachAttendance['sessions'];
  session: NonNullable<CoachAttendance['session']>;
  players: Player[];
}) {
  const t = useTranslations('coach.attendance');
  const common = useTranslations('common');
  const status = useTranslations('coach.status');
  const router = useRouter();
  const { run, busy, error } = useAction();
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>(() =>
    Object.fromEntries(players.flatMap(({ id, mark }) => (mark ? [[id, mark]] : []))),
  );
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<Player | null>(null);
  const [reason, setReason] = useState('');
  const [short, setShort] = useState(false);
  const [saved, setSaved] = useState<AttendanceSaved | null>(null);

  const free = players.filter(({ excused }) => !excused);
  const left = free.filter(({ id }) => !marks[id]).length;
  const mark = (id: string, value: AttendanceMark) => setMarks({ ...marks, [id]: value });
  const unmark = (id: string) =>
    setMarks(Object.fromEntries(Object.entries(marks).filter(([key]) => key !== id)));
  const override = (value: AttendanceMark) => {
    if (!asking) return;
    if (reason.trim().length < 5) return setShort(true);
    mark(asking.id, value);
    setReasons({ ...reasons, [asking.id]: reason.trim() });
    setAsking(null);
  };

  if (saved) {
    return (
      <Success
        title={t('saved')}
        text={f.dots(
          saved.session.title,
          t('attended', { count: saved.attended }),
          t('absent', { count: saved.absent }),
          saved.excused > 0 && t('excused', { count: saved.excused }),
        )}
        actions={
          <>
            <ButtonLink href="/coach">{t('back')}</ButtonLink>
            <Button variant="outline" onClick={() => setSaved(null)}>
              {common('edit')}
            </Button>
          </>
        }
      >
        <p className="text-center text-sm text-steel">
          {t(saved.absent ? 'savedAbsent' : 'savedText')}
        </p>
      </Success>
    );
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <Select
          className="w-full max-w-md"
          label={t('session')}
          value={session.id}
          onChange={(event) =>
            router.push(`/coach/attendance?team=${teamId}&session=${event.target.value}`)
          }
        >
          {sessions.map(({ id, title, startsAt }) => (
            <option key={id} value={id}>
              {f.dots(f.moment(startsAt), title)}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-3">
          <Button variant="quiet" onClick={() => setMarks({})}>
            {t('clear')}
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              setMarks({
                ...marks,
                ...Object.fromEntries(free.map(({ id }) => [id, 'ATTENDED' as const])),
              })
            }
          >
            {t('all')}
          </Button>
        </div>
      </div>
      <Card
        title={t('list')}
        note={t('subtitle', { done: free.length - left, total: free.length })}
      >
        <ul className="gap-x-10 lg:columns-2">
          {players.map((player) => {
            const { id, name, shirtNo, excused } = player;
            const value = marks[id];
            return (
              <li
                key={id}
                className="flex break-inside-avoid flex-wrap items-center gap-3 border-b border-border py-3"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-tint text-xs font-bold text-ink">
                  {shirtNo ?? '–'}
                </span>
                <span className="min-w-28 grow">
                  <span className="block font-bold">{name}</span>
                  <span className={cx('block text-xs', excused ? 'text-red' : 'text-steel')}>
                    {excused && value
                      ? t('overridden')
                      : status(excused ? 'MEDICAL_HOLD' : 'CLEARED')}
                  </span>
                </span>
                {excused ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-bg px-4 py-2.5 text-xs text-slate">
                      {value ? t(`mark.${value}`) : t('excusedPlayer')}
                    </span>
                    {value ? (
                      <Button variant="quiet" className="px-2" onClick={() => unmark(id)}>
                        {t('undo')}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setReason('');
                          setShort(false);
                          setAsking(player);
                        }}
                      >
                        {t('override')}
                      </Button>
                    )}
                  </span>
                ) : (
                  <span role="group" aria-label={name} className="flex gap-1">
                    {attendanceMarks.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={value === option}
                        aria-label={t('markPlayer', { name, mark: t(`mark.${option}`) })}
                        onClick={() => mark(id, option)}
                        className={cx(
                          'min-h-11 rounded-lg border px-4 text-sm font-bold',
                          option === 'ATTENDED'
                            ? value === option
                              ? 'border-blue bg-blue text-white'
                              : 'border-blue bg-white text-ink hover:bg-tint'
                            : value === option
                              ? 'border-red bg-red text-white'
                              : 'border-red bg-white text-red hover:bg-red-tint',
                        )}
                      >
                        {t(`mark.${option}`)}
                      </button>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <div className="mx-auto mt-5 max-w-md space-y-3 text-center">
        {left > 0 && (
          <p role="status" className="text-sm text-slate">
            {t('left', { count: left })}
          </p>
        )}
        <Failure error={error} />
        <Button
          size="cta"
          className="w-full"
          busy={busy}
          disabled={left > 0}
          onClick={async () => {
            const result = await run(() =>
              api<AttendanceSaved>('PUT', `coach/sessions/${session.id}/attendance`, {
                body: {
                  marks: Object.entries(marks).map(([playerId, value]) => ({
                    playerId,
                    status: value,
                    reason: reasons[playerId],
                  })),
                },
              }),
            );
            if (!result) return;
            setSaved(result.data);
            window.scrollTo(0, 0);
            router.refresh();
          }}
        >
          {t('save')}
        </Button>
      </div>
      {asking && (
        <Dialog title={t('overrideTitle')} onClose={() => setAsking(null)}>
          <p className="mb-4 text-sm text-steel">{t('overrideText', { name: asking.name })}</p>
          <TextArea
            rows={3}
            maxLength={300}
            label={t('reason')}
            placeholder={t('reasonPlaceholder')}
            value={reason}
            error={short && reason.trim().length < 5 ? t('reasonShort') : undefined}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="mt-5 flex flex-wrap gap-3">
            <Button onClick={() => override('ATTENDED')}>{t('markAttended')}</Button>
            <Button variant="outline" onClick={() => override('ABSENT')}>
              {t('markAbsent')}
            </Button>
            <Button variant="quiet" onClick={() => setAsking(null)}>
              {common('cancel')}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
