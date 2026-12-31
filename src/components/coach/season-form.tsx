'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useFieldArray, useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Select, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { schemaResolver } from '@/lib/form';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { type CoachSeason, type SaveSeasonPlanInput, saveSeasonPlanSchema } from '@/shared';

interface Row {
  weekday: string;
  from: string;
  to: string;
  title: string;
  type: 'COURT' | 'GYM';
  facilityId: string;
}
const empty: Row = { weekday: '6', from: '', to: '', title: '', type: 'COURT', facilityId: '' };

/** One normal week. The club makes the season out of it. */
export function SeasonForm({
  teamId,
  seasonId,
  week,
  places,
}: {
  teamId: string;
  seasonId: string;
  week: CoachSeason['week'];
  places: CoachSeason['places'];
}) {
  const t = useTranslations('coach.season');
  const types = useTranslations('coach.type');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const form = useForm<{ sessions: Row[] }, unknown, SaveSeasonPlanInput>({
    defaultValues: {
      sessions: week.length
        ? week.map((row) => ({
            weekday: String(row.weekday),
            from: row.from,
            to: row.to,
            title: row.title,
            type: row.type,
            facilityId: row.place?.id ?? '',
          }))
        : [empty],
    },
    resolver: schemaResolver<{ sessions: Row[] }, SaveSeasonPlanInput>(
      saveSeasonPlanSchema,
      t('check'),
      ({ sessions }) => ({
        teamId,
        seasonId,
        ready: false,
        sessions: sessions.map((row) => ({ ...row, weekday: Number(row.weekday) })),
      }),
    ),
  });
  const { control, register } = form;
  const { errors } = form.formState;
  const rows = useFieldArray({ control, name: 'sessions' });
  const save = (ready: boolean) =>
    form.handleSubmit(async (body) => {
      const result = await run(() =>
        api<{ clashes: number }>('PUT', 'coach/season', { body: { ...body, ready } }),
      );
      if (!result) return;
      const { clashes } = result.data;
      toast(
        [t(ready ? 'sent' : 'drafted'), clashes > 0 && t('clashes', { count: clashes })]
          .filter(Boolean)
          .join(' '),
      );
      router.refresh();
    });
  return (
    <Card title={t('week')}>
      <form method="post" noValidate onSubmit={save(true)} className="space-y-4">
        {rows.fields.map((field, index) => {
          const wrong = errors.sessions?.[index];
          const name = `sessions.${index}` as const;
          return (
            <fieldset key={field.id} className="rounded-xl border border-border p-4">
              <legend className="px-1 text-sm font-bold">
                {t('number', { number: index + 1 })}
              </legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Select label={t('day')} {...register(`${name}.weekday`)}>
                  {[6, 0, 1, 2, 3, 4, 5].map((day) => (
                    <option key={day} value={day}>
                      {f.dayName(day)}
                    </option>
                  ))}
                </Select>
                <TextField
                  type="time"
                  label={t('from')}
                  error={wrong?.from?.message}
                  {...register(`${name}.from`)}
                />
                <TextField
                  type="time"
                  label={t('to')}
                  error={wrong?.to?.message}
                  {...register(`${name}.to`)}
                />
                <TextField
                  maxLength={80}
                  label={t('name')}
                  error={wrong?.title?.message}
                  {...register(`${name}.title`)}
                />
                <Select label={t('type')} {...register(`${name}.type`)}>
                  <option value="COURT">{types('COURT')}</option>
                  <option value="GYM">{types('GYM')}</option>
                </Select>
                <Select
                  label={t('place')}
                  error={wrong?.facilityId?.message}
                  {...register(`${name}.facilityId`)}
                >
                  <option value="">{t('choose')}</option>
                  {places.map(({ id, name: label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
              {rows.fields.length > 1 && (
                <Button
                  variant="quiet"
                  className="mt-2 text-red"
                  onClick={() => rows.remove(index)}
                >
                  <Icon name="trash" />
                  {t('remove', { number: index + 1 })}
                </Button>
              )}
            </fieldset>
          );
        })}
        <Button
          variant="outline"
          className="w-full"
          disabled={rows.fields.length >= 14}
          onClick={() => rows.append(empty)}
        >
          + {t('add')}
        </Button>
        <Failure error={error} said />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" busy={busy}>
            {t('ready')}
          </Button>
          <Button variant="outline" size="lg" disabled={busy} onClick={() => void save(false)()}>
            {t('draft')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
