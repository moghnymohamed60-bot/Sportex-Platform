'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { NewPassword } from '@/components/entry/new-password';
import { useNewPassword } from '@/components/entry/use-new-password';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { PasswordField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';

export function ChangePassword({ back }: { back: string }) {
  const t = useTranslations('changePassword');
  const router = useRouter();
  const toast = useToast();
  const form = useNewPassword();
  const { run, busy, error } = useAction();
  const [current, setCurrent] = useState('');
  const [missing, setMissing] = useState(false);
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        setMissing(!current);
        void form.handleSubmit(async ({ password }) => {
          if (!current) return;
          const done = await run(() =>
            api('POST', 'auth/change-password', { body: { currentPassword: current, password } }),
          );
          if (!done) return;
          toast(t('changed'));
          router.push(back);
        })(event);
      }}
    >
      <PasswordField
        label={t('current')}
        autoComplete="current-password"
        value={current}
        error={missing && !current ? t('required') : undefined}
        onChange={(event) => setCurrent(event.target.value)}
      />
      <NewPassword form={form} />
      <Failure error={error} />
      <Button type="submit" size="lg" busy={busy} className="w-full">
        {t('save')}
      </Button>
    </form>
  );
}
