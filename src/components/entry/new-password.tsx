'use client';
import { useTranslations } from 'next-intl';
import type { UseFormReturn } from 'react-hook-form';
import { Icon } from '@/components/ui/icon';
import { PasswordField } from '@/components/ui/field';
import { cx } from '@/lib/cx';
import { passwordRules } from '@/shared';

const rules = Object.entries(passwordRules) as [
  keyof typeof passwordRules,
  (value: string) => boolean,
][];

/** A new password twice, with the rules it already meets. */
export function NewPassword({
  form,
}: {
  form: UseFormReturn<{ password: string; confirm: string }, unknown, { password: string }>;
}) {
  const t = useTranslations('password');
  const label = useTranslations('fields');
  const value = form.watch('password');
  const { errors } = form.formState;
  const met = rules.filter(([, rule]) => rule(value)).length;
  return (
    <>
      <PasswordField
        label={label('password')}
        placeholder={t('placeholder')}
        autoComplete="new-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <PasswordField
        label={t('confirm')}
        placeholder={t('confirmPlaceholder')}
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...form.register('confirm')}
      />
      <div>
        <p className="text-xs font-semibold text-ink">
          {t(met === rules.length ? 'strong' : 'title')}
        </p>
        <div aria-hidden className="mt-1 grid grid-cols-4 gap-2">
          {rules.map(([name], index) => (
            <span
              key={name}
              className={cx('h-1 rounded-full', index < met ? 'bg-blue' : 'bg-border')}
            />
          ))}
        </div>
        <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
          {rules.map(([name, rule]) => {
            const done = rule(value);
            return (
              <li
                key={name}
                className={cx('flex items-center gap-1.5', done ? 'text-ink' : 'text-steel')}
              >
                <Icon name={done ? 'check' : 'none'} className="size-4" />
                <span aria-hidden>{t(name)}</span>
                <span className="sr-only">{t(done ? 'met' : 'notMet', { rule: t(name) })}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
