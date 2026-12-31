'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Choices, Select, Switch, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Chip } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api, ApiError } from '@/lib/api';
import { number, optional, schemaResolver } from '@/lib/form';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import {
  createSessionSchema,
  type CreateSessionInput,
  type Places,
  type Session,
  type SessionAdded,
  sessionTypes,
} from '@/shared';

interface Values {
  type: Session['type'];
  title: string;
  day: string;
  from: string;
  to: string;
  /** A place of the club, or OTHER for one that is typed. */
  place: string;
  location: string;
  note: string;
  opponentId: string;
  venue: 'HOME' | 'AWAY';
  drills: { name: string; minutes: string }[];
}
const OTHER = 'other';
const stateTone = { FREE: 'blue', BOOKED: 'grey', MAINTENANCE: 'amber' } as const;
const stateText = { FREE: 'free', BOOKED: 'booked', MAINTENANCE: 'maintenance' } as const;

/** A new session, or the changes to one that is still to come. */
export function SessionForm({
  teamId,
  today,
  day,
  opponents,
  players,
  held,
  session,
  facilityId,
}: {
  teamId: string;
  today: string;
  day: string;
  opponents: { id: string; name: string }[];
  players: number;
  /** Names of the players on medical hold. */
  held: string[];
  session?: Session;
  facilityId?: string | null;
}) {
  const t = useTranslations('coach.add');
  const kinds = useTranslations('coach.type');
  const venues = useTranslations('venue');
  const common = useTranslations('common');
  const roster = useTranslations('coach.roster');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const [notify, setNotify] = useState(true);
  const [places, setPlaces] = useState<Places['items'] | null>(null);
  const form = useForm<Values, unknown, CreateSessionInput>({
    defaultValues: {
      type: session?.type ?? 'COURT',
      title: session?.title ?? '',
      day,
      from: session ? f.clock(session.startsAt) : '',
      to: session ? f.clock(session.endsAt) : '',
      place: facilityId ?? (session?.location ? OTHER : ''),
      location: facilityId ? '' : (session?.location ?? ''),
      note: session?.note ?? '',
      opponentId: '',
      venue: session?.match?.venue ?? 'HOME',
      drills: session?.drills.length
        ? session.drills.map(({ name, sets }) => ({
            name: sets && !/^\d+ min$/.test(sets) ? `${name} ${sets}` : name,
            minutes: sets?.match(/^(\d+) min$/)?.[1] ?? '',
          }))
        : [{ name: '', minutes: '' }],
    },
    resolver: schemaResolver<Values, CreateSessionInput>(
      createSessionSchema,
      () => t('check'),
      (values) => {
        const match = values.type === 'MATCH';
        const rest = values.type === 'REST';
        const club = values.place && values.place !== OTHER ? values.place : undefined;
        const rival = opponents.find(({ id }) => id === values.opponentId);
        return {
          teamId,
          type: values.type,
          title:
            optional(values.title) ??
            (rest ? t('restName') : rival && t('matchTitle', { opponent: rival.name })),
          day: values.day,
          from: rest ? undefined : optional(values.from),
          to: rest ? undefined : optional(values.to),
          facilityId: rest ? undefined : club,
          location: rest || club ? undefined : optional(values.location),
          note: optional(values.note),
          drills: values.drills
            .filter(({ name }) => name.trim())
            .map(({ name, minutes }) => ({ name, minutes: rest ? undefined : number(minutes) })),
          notify,
          // A fixture that exists keeps its opponent.
          opponentId: match ? (optional(values.opponentId) ?? session?.id) : undefined,
          venue: match ? values.venue : undefined,
        };
      },
      (path) => (path === 'facilityId' ? 'place' : path),
    ),
  });
  const { control, register } = form;
  const { errors } = form.formState;
  const drills = useFieldArray({ control, name: 'drills' });
  const now = useWatch({ control }) as Values;
  const { type } = now;
  const rest = type === 'REST';
  const total = now.drills.reduce((sum, drill) => sum + (Number(drill.minutes) || 0), 0);

  const ready = !rest && now.day && now.from && now.to > now.from;
  const wanted = ready
    ? `day=${now.day}&from=${now.from}&to=${now.to}${session ? `&except=${session.id}` : ''}`
    : null;
  useEffect(() => {
    if (!wanted) return;
    let old = false;
    api<Places>('GET', `coach/places?${wanted}`).then(
      ({ items }) => old || setPlaces(items),
      () => undefined,
    );
    return () => {
      old = true;
    };
  }, [wanted]);
  // Before a time is chosen the list only offers the names.
  useEffect(() => {
    if (wanted || places) return;
    let old = false;
    api<Places>('GET', `coach/places?day=${today}&from=00:00&to=00:01`).then(
      ({ items }) => old || setPlaces(items),
      () => undefined,
    );
    return () => {
      old = true;
    };
  }, [wanted, places, today]);

  const taken = error instanceof ApiError && error.fields?.facilityId;
  const past = error instanceof ApiError && error.fields?.day;
  const matchFixed = session?.type === 'MATCH';
  return (
    <form
      noValidate
      className="grid items-start gap-5 lg:grid-cols-[1.8fr_1fr]"
      onSubmit={form.handleSubmit(async (body) => {
        const result = await run(() =>
          session
            ? api<SessionAdded>('PUT', `coach/sessions/${session.id}`, { body })
            : api<SessionAdded>('POST', 'coach/sessions', { body }),
        );
        if (!result) return;
        const { notified } = result.data;
        toast(
          `${t(session ? 'changed' : 'added')}. ${
            notified ? t('notified', { count: notified }) : t('quiet')
          }`,
        );
        router.push(`/coach/plan?team=${teamId}&day=${body.day}`);
        router.refresh();
      })}
    >
      <div className="space-y-5">
        <Card title={t('details')}>
          <div className="space-y-5">
            {!matchFixed && (
              <Choices
                label={t('type')}
                columns="grid-cols-2 sm:grid-cols-4"
                value={type}
                onChange={(value) => form.setValue('type', value)}
                options={sessionTypes
                  .filter((value) => !session || value !== 'MATCH')
                  .map((value) => ({
                    value,
                    label: kinds(value),
                    disabled: value === 'MATCH' && !opponents.length,
                  }))}
              />
            )}
            {!opponents.length && !session && (
              <p className="text-xs text-steel">{t('noOpponents')}</p>
            )}
            {matchFixed && <p className="text-sm text-steel">{t('opponentFixed')}</p>}
            <div className="grid gap-5 sm:grid-cols-2">
              {type === 'MATCH' && !session && (
                <Select
                  label={t('opponent')}
                  error={errors.opponentId?.message}
                  {...register('opponentId')}
                >
                  <option value="">{t('chooseOpponent')}</option>
                  {opponents.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              )}
              {type === 'MATCH' && (
                <Select label={t('venue')} {...register('venue')}>
                  <option value="HOME">{venues('HOME')}</option>
                  <option value="AWAY">{venues('AWAY')}</option>
                </Select>
              )}
              <TextField
                className={type === 'MATCH' ? 'sm:col-span-2' : ''}
                label={
                  rest || type === 'MATCH' ? common('optional', { label: t('name') }) : t('name')
                }
                placeholder={rest ? t('restName') : t('namePlaceholder')}
                error={errors.title?.message}
                {...register('title')}
              />
              <TextField
                type="date"
                label={t('date')}
                min={today}
                error={errors.day?.message ?? (past ? t('past') : undefined)}
                {...register('day')}
              />
              {!rest && (
                <>
                  <TextField
                    type="time"
                    label={t('starts')}
                    error={errors.from?.message}
                    {...register('from')}
                  />
                  <TextField
                    type="time"
                    label={t('ends')}
                    error={errors.to?.message}
                    {...register('to')}
                  />
                  <Select
                    label={t('place')}
                    error={
                      errors.place?.message ??
                      (now.place === OTHER ? undefined : errors.location?.message) ??
                      (taken ? t('placeTaken') : undefined)
                    }
                    // The list arrives after the first paint, so the value is set by hand.
                    value={now.place}
                    onChange={(event) => form.setValue('place', event.target.value)}
                  >
                    <option value="">{t('choosePlace')}</option>
                    {places?.map(({ id, name, state }) => (
                      <option key={id} value={id} disabled={Boolean(wanted) && state !== 'FREE'}>
                        {wanted && state !== 'FREE' ? f.dots(name, t(stateText[state])) : name}
                      </option>
                    ))}
                    <option value={OTHER}>{t('other')}</option>
                  </Select>
                  {now.place === OTHER && (
                    <TextField
                      label={t('otherName')}
                      error={errors.location?.message}
                      {...register('location')}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        </Card>
        <Card
          title={rest ? t('tips') : t('training')}
          note={rest ? undefined : t('trainingNote')}
          aside={total > 0 && !rest && <Chip>{t('total', { count: total })}</Chip>}
        >
          <ul className="space-y-3">
            {drills.fields.map((field, index) => (
              <li key={field.id} className="flex items-start gap-2 sm:gap-3">
                <TextField
                  hideLabel
                  className="min-w-0 grow"
                  label={`${t('drillName')} ${index + 1}`}
                  placeholder={t('drillName')}
                  error={errors.drills?.[index]?.name?.message}
                  {...register(`drills.${index}.name`)}
                />
                {!rest && (
                  <TextField
                    hideLabel
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={180}
                    className="w-24 shrink-0 sm:w-32"
                    label={`${t('minutes')} ${index + 1}`}
                    placeholder={t('minutes')}
                    error={errors.drills?.[index]?.minutes?.message}
                    {...register(`drills.${index}.minutes`)}
                  />
                )}
                <button
                  type="button"
                  aria-label={t('removeDrill', {
                    name: now.drills[index]?.name || `${t('drillName')} ${index + 1}`,
                  })}
                  onClick={() => drills.remove(index)}
                  className="grid size-12 shrink-0 place-items-center rounded-xl text-red hover:bg-red-tint"
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          <Button
            variant="outline"
            className="mt-3 w-full"
            disabled={drills.fields.length >= 12}
            onClick={() => drills.append({ name: '', minutes: '' })}
          >
            + {t(rest ? 'addTip' : 'addDrill')}
          </Button>
        </Card>
        <Card>
          <TextArea
            rows={2}
            maxLength={300}
            label={common('optional', { label: t('note') })}
            placeholder={t('notePlaceholder')}
            error={errors.note?.message}
            {...register('note')}
          />
        </Card>
      </div>
      <div className="space-y-5">
        <Card title={t('clearance')} note={t('clearanceNote')}>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center justify-between gap-3">
              <span className="font-semibold">
                {t('cleared', { count: players - held.length })}
              </span>
              <Chip>{roster('cleared')}</Chip>
            </li>
            {held.map((name) => (
              <li key={name} className="flex items-center justify-between gap-3">
                <span className="font-semibold">{name}</span>
                <Chip tone="red">{roster('notCleared')}</Chip>
              </li>
            ))}
          </ul>
        </Card>
        {!rest && (
          <Card
            title={t('places')}
            note={wanted ? f.dots(f.shortDay(now.day), `${now.from} – ${now.to}`) : t('placesHint')}
          >
            {wanted && (
              <ul className="space-y-3 text-sm" aria-live="polite">
                {places?.map(({ id, name, state }) => (
                  <li key={id} className="flex items-center justify-between gap-3">
                    <span>{name}</span>
                    <Chip tone={stateTone[state]}>{t(stateText[state])}</Chip>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <Card>
          <Switch
            label={t('notify')}
            text={t('assigned', { count: players })}
            checked={notify}
            onChange={setNotify}
          />
        </Card>
        <Failure
          error={error}
          overrides={{
            CONFLICT: t(taken ? 'placeTaken' : 'clash'),
            ...(past && { VALIDATION_FAILED: t('past') }),
          }}
        />
        <Button type="submit" size="cta" className="w-full" busy={busy}>
          {t(
            session
              ? notify
                ? 'saveChanges'
                : 'saveChangesQuiet'
              : notify
                ? 'publish'
                : 'saveQuiet',
          )}
        </Button>
      </div>
    </form>
  );
}
