'use client';
import { useTranslations } from 'next-intl';
import { Checkbox, Select, TextField } from '@/components/ui/field';
import { number, piastres } from '@/lib/form';
import { type AdminPlan, savePlanSchema } from '@/shared';
import { DialogButton, SaveForm, useSave } from './save-form';

export function PlanButton({ plan }: { plan?: AdminPlan }) {
  const t = useTranslations('staff.plans');
  const common = useTranslations('common');
  return (
    <DialogButton
      variant={plan ? 'outline' : 'primary'}
      title={t(plan ? 'edit' : 'add')}
      label={plan ? common('edit') : t('add')}
      aria-label={plan && `${common('edit')}: ${plan.name}`}
      form={(close) => <PlanForm plan={plan} close={close} />}
    />
  );
}

function PlanForm({ plan, close }: { plan?: AdminPlan; close: () => void }) {
  const t = useTranslations('staff.plans');
  const types = useTranslations('memberType');
  const common = useTranslations('common');
  const { form, errors, send } = useSave({
    schema: savePlanSchema,
    values: {
      name: plan?.name ?? '',
      memberType: plan?.memberType ?? 'MAIN',
      months: String(plan?.months ?? 12),
      pricePiastres: plan ? String(plan.pricePiastres / 100) : '',
      isActive: plan?.isActive ?? true,
    },
    toInput: (values) => ({
      ...values,
      months: number(values.months),
      pricePiastres: piastres(values.pricePiastres),
    }),
    method: plan ? 'PUT' : 'POST',
    path: plan ? `admin/plans/${plan.id}` : 'admin/plans',
    done: t('saved'),
    then: close,
  });
  const { register } = form;
  return (
    <SaveForm send={send} label={common('save')} cancel={close}>
      <TextField label={t('name')} error={errors.name?.message} {...register('name')} />
      <Select label={t('type')} {...register('memberType')}>
        <option value="MAIN">{types('MAIN')}</option>
        <option value="AFFILIATE">{types('AFFILIATE')}</option>
      </Select>
      <TextField
        type="number"
        min={1}
        max={60}
        label={t('lengthMonths')}
        error={errors.months?.message}
        {...register('months')}
      />
      <TextField
        type="number"
        min={1}
        step="any"
        label={t('priceEgp')}
        hint={t('priceHint')}
        error={errors.pricePiastres?.message}
        {...register('pricePiastres')}
      />
      <Checkbox label={t('sell')} {...register('isActive')} />
    </SaveForm>
  );
}
