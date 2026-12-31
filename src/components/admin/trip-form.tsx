'use client';
import { useTranslations } from 'next-intl';
import { Checkbox, TextArea, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/parts';
import { lines, number, piastres } from '@/lib/form';
import * as f from '@/lib/format';
import { type AdminTrip, saveTripSchema } from '@/shared';
import { DialogButton, SaveForm, useSave } from './save-form';

export function TripButton({ trip }: { trip?: AdminTrip }) {
  const t = useTranslations('staff.trips');
  const common = useTranslations('common');
  return (
    <DialogButton
      variant={trip ? 'outline' : 'primary'}
      title={t(trip ? 'edit' : 'add')}
      label={trip ? common('edit') : t('add')}
      aria-label={trip && `${common('edit')}: ${trip.title}`}
      form={(close) => <TripForm trip={trip} close={close} />}
    />
  );
}

function TripForm({ trip, close }: { trip?: AdminTrip; close: () => void }) {
  const t = useTranslations('staff.trips');
  const common = useTranslations('common');
  const { form, errors, send } = useSave({
    schema: saveTripSchema,
    values: {
      title: trip?.title ?? '',
      city: trip?.city ?? '',
      summary: trip?.summary ?? '',
      startDay: trip ? f.clubDay(trip.startsAt) : '',
      startTime: trip ? f.clock(trip.startsAt) : '',
      endDay: trip ? f.clubDay(trip.endsAt) : '',
      endTime: trip ? f.clock(trip.endsAt) : '',
      meetingPoint: trip?.meetingPoint ?? '',
      included: trip?.included.join('\n') ?? '',
      pricePiastres: trip ? String(trip.pricePiastres / 100) : '',
      capacity: trip ? String(trip.capacity) : '',
      open: trip ? trip.status === 'OPEN' : true,
    },
    toInput: (values) => ({
      ...values,
      included: lines(values.included),
      pricePiastres: piastres(values.pricePiastres),
      capacity: number(values.capacity),
      imageId: trip?.imageId ?? null,
    }),
    method: trip ? 'PUT' : 'POST',
    path: trip ? `admin/trips/${trip.id}` : 'admin/trips',
    done: t('saved'),
    then: close,
  });
  const { register } = form;
  return (
    <SaveForm send={send} label={common('save')} cancel={close}>
      {trip && trip.taken > 0 && <Notice>{t('tells', { count: trip.taken })}</Notice>}
      <TextField label={t('name')} error={errors.title?.message} {...register('title')} />
      <TextField label={t('city')} error={errors.city?.message} {...register('city')} />
      <TextArea
        maxLength={2000}
        label={t('summary')}
        error={errors.summary?.message}
        {...register('summary')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          type="date"
          label={t('startDay')}
          error={errors.startDay?.message}
          {...register('startDay')}
        />
        <TextField
          type="time"
          label={t('startTime')}
          error={errors.startTime?.message}
          {...register('startTime')}
        />
        <TextField
          type="date"
          label={t('endDay')}
          error={errors.endDay?.message}
          {...register('endDay')}
        />
        <TextField
          type="time"
          label={t('endTime')}
          error={errors.endTime?.message}
          {...register('endTime')}
        />
      </div>
      <TextField
        label={t('meetingPoint')}
        error={errors.meetingPoint?.message}
        {...register('meetingPoint')}
      />
      <TextArea
        label={t('included')}
        hint={t('includedHint')}
        error={errors.included?.message}
        {...register('included')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          type="number"
          min={1}
          step="any"
          label={t('priceEgp')}
          error={errors.pricePiastres?.message}
          {...register('pricePiastres')}
        />
        <TextField
          type="number"
          min={1}
          max={500}
          label={t('capacity')}
          error={errors.capacity?.message}
          {...register('capacity')}
        />
      </div>
      <Checkbox label={t('open')} {...register('open')} />
    </SaveForm>
  );
}
