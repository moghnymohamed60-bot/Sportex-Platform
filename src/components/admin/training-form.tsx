'use client';
import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';
import { ActionButton } from '@/components/ui/action';
import { Select, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { meet } from '@/lib/slots';
import { addWeeklySchema, changeWeeklySchema, type SeasonPage, type WeeklySession } from '@/shared';
import { SaveForm, useSave } from './save-form';

/** A free time that was chosen in the calendar. */
export interface Draft {
  weekday: number;
  from: string;
  to: string;
}
interface Values {
  weekdays: string[];
  from: string;
  to: string;
  title: string;
  type: 'COURT' | 'GYM';
  facilityId: string;
}

/** Adds one training time on one or more days, or changes the one that was opened. */
export function TrainingForm({
  draft,
  weekly,
  team,
  seasonId,
  others,
  places,
  close,
}: {
  draft: Draft | null;
  weekly?: WeeklySession;
  team: NonNullable<SeasonPage['team']>;
  seasonId: string;
  others: SeasonPage['others'];
  places: SeasonPage['places'];
  close: () => void;
}) {
  const t = useTranslations('admin.season');
  const types = useTranslations('coach.type');
  const slot = weekly ?? draft;
  const { form, errors, send } = useSave<Values, unknown>({
    schema: weekly ? changeWeeklySchema : addWeeklySchema,
    values: {
      weekdays: [String(slot?.weekday ?? 6)],
      from: slot?.from ?? '',
      to: slot?.to ?? '',
      title: weekly?.title ?? '',
      type: weekly?.type ?? 'COURT',
      // Most trainings of a team are in the same place.
      facilityId: weekly ? (weekly.place?.id ?? '') : (team.week[0]?.place?.id ?? ''),
    },
    toInput: ({ weekdays, ...rest }) =>
      weekly
        ? { ...rest, weekday: Number(weekdays) }
        : { ...rest, teamId: team.id, seasonId, weekdays: weekdays.map(Number) },
    method: weekly ? 'PUT' : 'POST',
    path: weekly ? `admin/weekly/${weekly.id}/time` : 'admin/weekly',
    done: t(weekly ? 'timeSaved' : 'timeAdded'),
    then: close,
  });
  const { register, control } = form;
  const [weekdays, from, to] = useWatch({ control, name: ['weekdays', 'from', 'to'] });
  const days = [weekdays].flat().map(Number);
  // What other teams have at this time, so that a clash shows before it is saved.
  const same = others.filter((row) => days.includes(row.weekday) && meet(row, { from, to }));
  const away = team.coach ? same.find(({ coach }) => coach === team.coach) : undefined;
  return (
    <SaveForm send={send} label={t(weekly ? 'timeSave' : 'timeAdd')} cancel={close}>
      {weekly ? (
        <Select label={t('day')} {...register('weekdays')}>
          {[6, 0, 1, 2, 3, 4, 5].map((day) => (
            <option key={day} value={day}>
              {f.dayName(day)}
            </option>
          ))}
        </Select>
      ) : (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">{t('days')}</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {[6, 0, 1, 2, 3, 4, 5].map((day) => (
              <label
                key={day}
                className="grid min-h-11 place-items-center rounded-xl border border-border text-sm font-semibold has-checked:border-blue has-checked:bg-blue has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
              >
                <input
                  type="checkbox"
                  value={day}
                  aria-label={f.dayName(day)}
                  className="sr-only"
                  {...register('weekdays')}
                />
                <span aria-hidden>{f.dayName(day).slice(0, 3)}</span>
              </label>
            ))}
          </div>
          {errors.weekdays && (
            <p role="alert" className="mt-1.5 text-xs text-red">
              {errors.weekdays.message}
            </p>
          )}
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-4">
        <TextField
          type="time"
          step={300}
          label={t('from')}
          error={errors.from?.message}
          {...register('from')}
        />
        <TextField
          type="time"
          step={300}
          label={t('to')}
          error={errors.to?.message}
          {...register('to')}
        />
      </div>
      <TextField
        label={t('what')}
        maxLength={80}
        error={errors.title?.message}
        {...register('title')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t('type')} {...register('type')}>
          <option value="COURT">{types('COURT')}</option>
          <option value="GYM">{types('GYM')}</option>
        </Select>
        <Select label={t('venue')} error={errors.facilityId?.message} {...register('facilityId')}>
          <option value="">{t('choose')}</option>
          {places.map(({ id, name }) => {
            const taken = same.find(({ place }) => place?.id === id);
            return (
              <option key={id} value={id}>
                {taken ? t('taken', { name, team: taken.team }) : name}
              </option>
            );
          })}
        </Select>
      </div>
      {away && (
        <Notice tone="amber">
          {t('coachAway', {
            coach: team.coach ?? '',
            team: away.team,
            day: f.dayName(away.weekday),
            time: f.hourRange(away.from, away.to),
          })}
        </Notice>
      )}
      {weekly && (
        <ActionButton
          variant="quiet"
          className="text-red"
          method="DELETE"
          path={`admin/weekly/${weekly.id}`}
          done={t('timeRemoved')}
          said
        >
          {t('timeRemove')}
        </ActionButton>
      )}
    </SaveForm>
  );
}
