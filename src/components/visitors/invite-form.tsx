'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { Button, ButtonLink } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { TextField } from '@/components/ui/field';
import { Card, Notice } from '@/components/ui/parts';
import { api, ApiError } from '@/lib/api';
import { cx } from '@/lib/cx';
import { optional, schemaResolver } from '@/lib/form';
import * as f from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { createVisitorSchema, type CreateVisitorInput, type Visitor } from '@/shared';

interface Values {
  name: string;
  nameAr: string;
  birthDate: string;
  phone: string;
  visitDate: string;
}
const messages: Record<string, string> = {
  name: 'nameLatin',
  nameAr: 'nameArabic',
  birthDate: 'dateRequired',
  phone: 'phoneInvalid',
  visitDate: 'dayRequired',
};

export function InviteForm({ days, memberUntil }: { days: string[]; memberUntil: string }) {
  const t = useTranslations('invite');
  const router = useRouter();
  const { run, busy, error } = useAction();
  const form = useForm<Values, unknown, CreateVisitorInput>({
    defaultValues: { name: '', nameAr: '', birthDate: '', phone: '', visitDate: '' },
    resolver: schemaResolver<Values, CreateVisitorInput>(
      createVisitorSchema,
      (field) => t(messages[field] ?? 'fill'),
      (values) => ({
        ...values,
        nameAr: optional(values.nameAr),
        phone: optional(values.phone),
      }),
    ),
  });
  const { errors } = form.formState;
  const visitDate = useWatch({ control: form.control, name: 'visitDate' });
  const twice = error instanceof ApiError && error.code === 'CONFLICT';
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={form.handleSubmit(async (body) => {
        const result = await run(() => api<Visitor>('POST', 'visitors', { body }));
        if (result) router.push(`/visitors/${result.data.id}`);
      })}
    >
      <Card title={t('details')} note={t('optional')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label={t('name')}
            placeholder={t('namePlaceholder')}
            autoComplete="off"
            error={errors.name?.message}
            {...form.register('name')}
          />
          <TextField
            label={<span lang="ar">{t('nameAr')}</span>}
            placeholder={t('nameArPlaceholder')}
            autoComplete="off"
            lang="ar"
            dir="rtl"
            error={errors.nameAr?.message}
            {...form.register('nameAr')}
          />
          <TextField
            type="date"
            label={t('birthDate')}
            max={days[0]}
            error={errors.birthDate?.message}
            {...form.register('birthDate')}
          />
          <TextField
            type="tel"
            label={t('phone')}
            placeholder={t('phonePlaceholder')}
            autoComplete="off"
            error={errors.phone?.message}
            {...form.register('phone')}
          />
        </div>
      </Card>
      <Card title={t('date')} note={t('none')}>
        <div role="group" aria-label={t('date')} className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {days.map((day) => {
            const on = day === visitDate;
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                aria-label={f.fullDay(day)}
                disabled={day > memberUntil}
                onClick={() => form.setValue('visitDate', day, { shouldValidate: true })}
                className={cx(
                  'min-h-15 rounded-xl border text-center leading-tight disabled:text-steel disabled:line-through',
                  on
                    ? 'border-blue bg-blue text-white'
                    : 'border-border bg-bg enabled:hover:border-blue',
                )}
              >
                <span className="block text-xs">{f.shortWeekday(day)}</span>
                <span className="block font-bold">{f.dayMonth(day)}</span>
              </button>
            );
          })}
        </div>
        <p role="status" className="mt-4 font-semibold text-ink">
          {visitDate && t('selected', { date: f.longDay(visitDate) })}
        </p>
        {errors.visitDate && (
          <p role="alert" className="text-sm text-red">
            {errors.visitDate.message}
          </p>
        )}
        {(days.at(-1) ?? '') > memberUntil && (
          <Notice tone="amber">
            {t('until', { date: f.date(memberUntil) })}{' '}
            <ButtonLink href="/membership/renew" variant="quiet" className="px-0">
              {t('renew')}
            </ButtonLink>
          </Notice>
        )}
      </Card>
      {twice ? <Notice tone="red">{t('conflict')}</Notice> : <Failure error={error} />}
      <div className="text-center">
        <Button type="submit" size="cta" className="w-full max-w-md" busy={busy}>
          {t('send')}
        </Button>
      </div>
    </form>
  );
}
