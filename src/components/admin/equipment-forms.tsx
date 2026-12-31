'use client';
import { useTranslations } from 'next-intl';
import { TextField } from '@/components/ui/field';
import { number } from '@/lib/form';
import { type AdminEquipment, orderEquipmentSchema, saveEquipmentSchema } from '@/shared';
import { DialogButton, SaveForm, useSave } from './save-form';

type Item = AdminEquipment['items'][number];

export function ItemButton({ item }: { item?: Item }) {
  const t = useTranslations('admin.equipment');
  const common = useTranslations('common');
  const title = item ? t('edit', { name: item.name }) : t('add');
  return (
    <DialogButton
      variant="outline"
      title={title}
      label={item ? common('edit') : t('add')}
      aria-label={title}
      form={(close) => <ItemForm item={item} close={close} />}
    />
  );
}

function ItemForm({ item, close }: { item?: Item; close: () => void }) {
  const t = useTranslations('admin.equipment');
  const common = useTranslations('common');
  const { form, errors, send } = useSave({
    schema: saveEquipmentSchema,
    values: {
      name: item?.name ?? '',
      total: String(item?.total ?? ''),
      inUse: String(item?.inUse ?? 0),
      lowLevel: String(item?.lowLevel ?? 5),
    },
    toInput: ({ name, total, inUse, lowLevel }) => ({
      name,
      total: number(total),
      inUse: number(inUse),
      lowLevel: number(lowLevel),
    }),
    method: item ? 'PUT' : 'POST',
    path: item ? `admin/equipment/items/${item.id}` : 'admin/equipment/items',
    done: t('saved'),
    then: close,
  });
  return (
    <SaveForm send={send} label={common('save')} cancel={close}>
      <TextField label={t('name')} error={errors.name?.message} {...form.register('name')} />
      {(['total', 'inUse', 'lowLevel'] as const).map((key) => (
        <TextField
          key={key}
          type="number"
          min={0}
          label={t(key)}
          error={errors[key]?.message}
          {...form.register(key)}
        />
      ))}
    </SaveForm>
  );
}

export function OrderButton({ id, item, short }: { id: string; item: string; short: number }) {
  const t = useTranslations('admin.equipment');
  return (
    <DialogButton
      title={t('orderTitle', { item })}
      label={t('order')}
      form={(close) => <OrderForm id={id} short={short} close={close} />}
    />
  );
}

function OrderForm({ id, short, close }: { id: string; short: number; close: () => void }) {
  const t = useTranslations('admin.equipment');
  const { form, errors, send } = useSave({
    schema: orderEquipmentSchema,
    values: { quantity: String(short) },
    toInput: ({ quantity }) => ({ quantity: number(quantity) }),
    path: `admin/equipment/requests/${id}/order`,
    done: t('orderDone'),
    then: close,
  });
  return (
    <SaveForm send={send} label={t('order')} cancel={close}>
      <TextField
        type="number"
        min={short}
        max={500}
        label={t('orderQuantity')}
        hint={t('orderText')}
        error={errors.quantity?.message}
        {...form.register('quantity')}
      />
    </SaveForm>
  );
}
