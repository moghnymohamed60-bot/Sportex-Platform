'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useWatch } from 'react-hook-form';
import { Select, Switch, TextField } from '@/components/ui/field';
import { Card } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { type AdjustPage, adjustSessionSchema } from '@/shared';
import { SaveForm, useSave } from './save-form';

export function AdjustForm({ page }: { page: AdjustPage }) {
  const t = useTranslations('admin.adjust');
  const router = useRouter();
  const { session, places, today } = page;
  const { form, errors, send } = useSave({
    schema: adjustSessionSchema,
    values: {
      day: f.clubDay(session.startsAt),
      from: f.clock(session.startsAt),
      to: f.clock(session.endsAt),
      facilityId: session.facilityId ?? '',
      everyWeek: false,
    },
    toInput: (values) => ({ ...values, facilityId: values.facilityId || null }),
    method: 'PUT',
    path: `admin/sessions/${session.id}`,
    done: (answer) => t('saved', { count: (answer as { changed: number }).changed }),
    then: () => router.push(`/admin/sessions?day=${form.getValues('day')}`),
  });
  const every = useWatch({ control: form.control, name: 'everyWeek' });
  const { register } = form;
  return (
    <Card title={t('title')}>
      <SaveForm send={send} label={t('save')} size="lg">
        <TextField
          type="date"
          min={today}
          label={t('day')}
          error={errors.day?.message}
          {...register('day')}
        />
        <div className="grid grid-cols-2 gap-4">
          <TextField
            type="time"
            label={t('from')}
            error={errors.from?.message}
            {...register('from')}
          />
          <TextField type="time" label={t('to')} error={errors.to?.message} {...register('to')} />
        </div>
        <Select label={t('place')} error={errors.facilityId?.message} {...register('facilityId')}>
          {!session.facilityId && (
            <option value="">
              {session.place ? t('keep', { name: session.place }) : t('none')}
            </option>
          )}
          {places.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        {session.weekly && (
          <Switch
            label={t('every')}
            text={t('everyText')}
            checked={every}
            onChange={(value) => form.setValue('everyWeek', value)}
          />
        )}
      </SaveForm>
    </Card>
  );
}
