'use client';
import { useTranslations } from 'next-intl';
import { Checkbox, Select, TextArea, TextField } from '@/components/ui/field';
import { Card } from '@/components/ui/parts';
import { number, piastres } from '@/lib/form';
import * as f from '@/lib/format';
import {
  type AdminCourt,
  type AdminFacilities,
  saveCourtSchema,
  scheduleMaintenanceSchema,
} from '@/shared';
import { DialogButton, SaveForm, useSave } from './save-form';

export function MaintenanceForm({
  places,
  today,
}: {
  places: AdminFacilities['places'];
  today: string;
}) {
  const t = useTranslations('admin.maintenance');
  const values = { placeId: '', day: today, from: '', to: '', details: '' };
  const { form, errors, send } = useSave({
    schema: scheduleMaintenanceSchema,
    values,
    path: 'admin/maintenance',
    done: t('saved'),
    then: () => form.reset(values),
  });
  const { register } = form;
  return (
    <Card title={t('title')} note={t('note')}>
      <SaveForm send={send} label={t('save')} size="lg">
        <Select label={t('place')} error={errors.placeId?.message} {...register('placeId')}>
          <option value="">{t('choose')}</option>
          {places.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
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
        <TextArea
          rows={3}
          maxLength={500}
          label={t('details')}
          error={errors.details?.message}
          {...register('details')}
        />
      </SaveForm>
    </Card>
  );
}

export function CourtButton({ court }: { court?: AdminCourt }) {
  const t = useTranslations('staff.courts');
  const common = useTranslations('common');
  return (
    <DialogButton
      variant="outline"
      title={t(court ? 'edit' : 'add')}
      label={court ? common('edit') : t('add')}
      aria-label={court && `${common('edit')}: ${court.name}`}
      form={(close) => <CourtForm court={court} close={close} />}
    />
  );
}

const hours = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => {
    const value = from + index;
    return (
      <option key={value} value={value}>
        {f.hour(`${String(value).padStart(2, '0')}:00`)}
      </option>
    );
  });

function CourtForm({ court, close }: { court?: AdminCourt; close: () => void }) {
  const t = useTranslations('staff.courts');
  const common = useTranslations('common');
  const { form, errors, send } = useSave({
    schema: saveCourtSchema,
    values: {
      name: court?.name ?? '',
      sport: court?.sport ?? '',
      surface: court?.surface ?? '',
      players: String(court?.players ?? 4),
      pricePiastres: court ? String(court.pricePiastres / 100) : '',
      depositPiastres: court ? String(court.depositPiastres / 100) : '',
      opensHour: String(court?.opensHour ?? 8),
      closesHour: String(court?.closesHour ?? 23),
      isActive: court?.isActive ?? true,
    },
    toInput: (values) => ({
      ...values,
      players: number(values.players),
      pricePiastres: piastres(values.pricePiastres),
      depositPiastres: piastres(values.depositPiastres),
      opensHour: Number(values.opensHour),
      closesHour: Number(values.closesHour),
      imageId: court?.imageId ?? null,
    }),
    method: court ? 'PUT' : 'POST',
    path: court ? `admin/courts/${court.id}` : 'admin/courts',
    done: t('saved'),
    then: close,
  });
  const { register } = form;
  return (
    <SaveForm send={send} label={common('save')} cancel={close}>
      <TextField label={t('name')} error={errors.name?.message} {...register('name')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t('sport')} error={errors.sport?.message} {...register('sport')} />
        <TextField label={t('surface')} error={errors.surface?.message} {...register('surface')} />
        <TextField
          type="number"
          min={2}
          max={30}
          label={t('players')}
          error={errors.players?.message}
          {...register('players')}
        />
        <span className="max-sm:hidden" />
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
          step="any"
          label={t('depositEgp')}
          error={errors.depositPiastres?.message}
          {...register('depositPiastres')}
        />
        <Select label={t('opens')} {...register('opensHour')}>
          {hours(0, 23)}
        </Select>
        <Select label={t('closes')} error={errors.closesHour?.message} {...register('closesHour')}>
          {hours(1, 24)}
        </Select>
      </div>
      <Checkbox label={t('bookable')} {...register('isActive')} />
      {court && court.upcoming > 0 && (
        <p className="text-xs text-steel">{t('keeps', { count: court.upcoming })}</p>
      )}
    </SaveForm>
  );
}
