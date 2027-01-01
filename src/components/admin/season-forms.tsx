'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Select, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import {
  saveSeasonSchema,
  type Season,
  type SeasonPage,
  type WeeklySession,
  weeklyCourtSchema,
} from '@/shared';
import { RangeCalendar } from './range-calendar';
import { DialogButton, SaveForm, useSave } from './save-form';

export function SeasonButton({
  season,
  today,
  locked,
}: {
  season?: Season;
  today: string;
  locked?: boolean;
}) {
  const t = useTranslations('admin.season');
  const title = t(season ? 'edit' : 'new');
  return (
    <DialogButton
      variant={season ? 'outline' : 'primary'}
      title={title}
      label={title}
      form={(close) => <SeasonForm season={season} today={today} locked={locked} close={close} />}
    />
  );
}

function SeasonForm({
  season,
  today,
  locked,
  close,
}: {
  season?: Season;
  today: string;
  locked?: boolean;
  close: () => void;
}) {
  const t = useTranslations('admin.season');
  const router = useRouter();
  const { form, errors, send } = useSave({
    schema: saveSeasonSchema,
    values: {
      name: season?.name ?? '',
      startsOn: season?.startsOn ?? '',
      endsOn: season?.endsOn ?? '',
      breaks: season?.breaks ?? [],
    },
    method: season ? 'PUT' : 'POST',
    path: season ? `admin/seasons/${season.id}` : 'admin/seasons',
    done: t('saved'),
    then: (answer) => {
      close();
      if (!season) router.push(`/admin/sessions/season?season=${(answer as { id: string }).id}`);
    },
  });
  const { control, register } = form;
  const breaks = useFieldArray({ control, name: 'breaks' });
  const [startsOn, endsOn, pauses] = useWatch({ control, name: ['startsOn', 'endsOn', 'breaks'] });
  // The calendar fills the dates of the season, or of the break that is being written.
  const [active, setActive] = useState<number | null>(null);
  const pause = active === null ? undefined : pauses[active];
  const pick = (day: string) => {
    const old = pause ?? { startsOn, endsOn };
    const set = (name: 'startsOn' | 'endsOn', value: string) =>
      form.setValue(pause ? `breaks.${active as number}.${name}` : name, value, {
        shouldValidate: form.formState.isSubmitted,
      });
    if (!old.startsOn || old.endsOn || day < old.startsOn) {
      set('startsOn', day);
      set('endsOn', '');
    } else {
      set('endsOn', day);
    }
  };
  return (
    <SaveForm send={send} label={t('save')} cancel={close}>
      {locked && <Notice>{t('locked')}</Notice>}
      <TextField label={t('name')} error={errors.name?.message} {...register('name')} />
      {!locked && (
        <RangeCalendar
          label={pause ? t('pickBreak', { name: pause.name || t('legend.BREAK') }) : t('pick')}
          today={today}
          season={{ startsOn, endsOn }}
          breaks={pauses}
          onPick={pick}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2" onFocus={() => setActive(null)}>
        <TextField
          type="date"
          readOnly={locked}
          label={t('starts')}
          error={errors.startsOn?.message}
          {...register('startsOn')}
        />
        <TextField
          type="date"
          readOnly={locked}
          label={t('ends')}
          error={errors.endsOn?.message}
          {...register('endsOn')}
        />
      </div>
      <fieldset className="space-y-4">
        <legend className="mb-2 text-sm font-semibold">{t('breaks')}</legend>
        {breaks.fields.map((field, index) => (
          <div
            key={field.id}
            onFocus={() => setActive(index)}
            className={cx(
              'space-y-3 rounded-xl border p-4',
              active === index ? 'border-blue' : 'border-border',
            )}
          >
            <div className="flex items-end gap-2">
              <TextField
                className="grow"
                readOnly={locked}
                label={t('breakName')}
                error={errors.breaks?.[index]?.name?.message}
                {...register(`breaks.${index}.name`)}
              />
              {!locked && (
                <button
                  type="button"
                  aria-label={t('removeBreak', { name: field.name || String(index + 1) })}
                  onClick={() => {
                    breaks.remove(index);
                    setActive(null);
                  }}
                  className="grid size-12 shrink-0 place-items-center rounded-xl text-red hover:bg-red-tint"
                >
                  <Icon name="trash" />
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                type="date"
                readOnly={locked}
                label={t('starts')}
                error={errors.breaks?.[index]?.startsOn?.message}
                {...register(`breaks.${index}.startsOn`)}
              />
              <TextField
                type="date"
                readOnly={locked}
                label={t('ends')}
                error={errors.breaks?.[index]?.endsOn?.message}
                {...register(`breaks.${index}.endsOn`)}
              />
            </div>
          </div>
        ))}
        {!locked && breaks.fields.length < 10 && (
          <Button
            variant="outline"
            onClick={() => {
              breaks.append({ name: '', startsOn: '', endsOn: '' });
              setActive(breaks.fields.length);
            }}
          >
            + {t('addBreak')}
          </Button>
        )}
      </fieldset>
    </SaveForm>
  );
}

/** A published training keeps its time. Only its place can still change for every week. */
export function WeeklyCourtForm({
  weekly,
  places,
  close,
}: {
  weekly: WeeklySession;
  places: SeasonPage['places'];
  close: () => void;
}) {
  const t = useTranslations('admin.season');
  const { form, errors, send } = useSave({
    schema: weeklyCourtSchema,
    values: { facilityId: weekly.place?.id ?? '' },
    method: 'PUT',
    path: `admin/weekly/${weekly.id}`,
    done: t('courtDone'),
    then: close,
  });
  return (
    <SaveForm send={send} label={t('courtSave')} cancel={close}>
      <Select
        label={t('venue')}
        hint={t('courtText')}
        error={errors.facilityId?.message}
        {...form.register('facilityId')}
      >
        {places.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
    </SaveForm>
  );
}
