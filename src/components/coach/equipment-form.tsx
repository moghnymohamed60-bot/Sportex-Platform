'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Select, TextArea, TextField } from '@/components/ui/field';
import { Card, Notice } from '@/components/ui/parts';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { number, optional, schemaResolver } from '@/lib/form';
import { useAction } from '@/lib/use-action';
import {
  type CoachEquipment,
  requestEquipmentSchema,
  type RequestEquipmentInput,
  requestPriorities,
} from '@/shared';

interface Values {
  itemId: string;
  quantity: string;
  neededOn: string;
  priority: (typeof requestPriorities)[number];
  note: string;
}
const empty: Values = { itemId: '', quantity: '', neededOn: '', priority: 'NORMAL', note: '' };

export function EquipmentForm({ items, today }: Pick<CoachEquipment, 'items' | 'today'>) {
  const t = useTranslations('coach.equipment');
  const common = useTranslations('common');
  const router = useRouter();
  const toast = useToast();
  const { run, busy, error } = useAction();
  const form = useForm<Values, unknown, RequestEquipmentInput>({
    defaultValues: empty,
    resolver: schemaResolver<Values, RequestEquipmentInput>(
      requestEquipmentSchema,
      t('check'),
      (values) => ({
        ...values,
        quantity: number(values.quantity),
        note: optional(values.note),
      }),
    ),
  });
  const { errors } = form.formState;
  const [itemId, quantity] = useWatch({ control: form.control, name: ['itemId', 'quantity'] });
  const item = items.find(({ id }) => id === itemId);
  const short = item && Number(quantity) > item.available;
  return (
    <Card title={t('new')}>
      <form
        method="post"
        noValidate
        className="grid gap-5 sm:grid-cols-2"
        onSubmit={form.handleSubmit(async (body) => {
          if (!(await run(() => api('POST', 'coach/equipment/requests', { body })))) return;
          toast(t('sent'));
          form.reset(empty);
          router.refresh();
        })}
      >
        <Select
          className="sm:col-span-2"
          label={t('item')}
          error={errors.itemId?.message}
          {...form.register('itemId')}
        >
          <option value="">{common('choose')}</option>
          {items.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <TextField
          type="number"
          inputMode="numeric"
          min={1}
          max={500}
          label={t('quantity')}
          error={errors.quantity?.message}
          {...form.register('quantity')}
        />
        <TextField
          type="date"
          min={today}
          label={t('neededBy')}
          error={errors.neededOn?.message}
          {...form.register('neededOn')}
        />
        <Select label={t('priority')} {...form.register('priority')}>
          {requestPriorities.map((value) => (
            <option key={value} value={value}>
              {t(value)}
            </option>
          ))}
        </Select>
        <TextArea
          rows={2}
          maxLength={300}
          className="sm:col-span-2"
          label={common('optional', { label: t('note') })}
          placeholder={t('notePlaceholder')}
          error={errors.note?.message}
          {...form.register('note')}
        />
        <div className="space-y-4 sm:col-span-2">
          {item && (
            <Notice tone={short ? 'amber' : 'blue'}>
              {t(short ? 'short' : 'available', { count: item.available })}
            </Notice>
          )}
          <Failure error={error} overrides={{ CONFLICT: t('twice') }} />
          <Button type="submit" size="lg" busy={busy} className="w-full sm:w-auto sm:min-w-80">
            {t('send')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
