'use client';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { PasswordField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { myDataHtml } from '@/lib/my-data';
import { useAction } from '@/lib/use-action';
import type { MyData } from '@/shared';

/** Asks for the password again before the two actions that matter most. */
function PasswordForm({
  label,
  submit,
  danger,
  onPassword,
  keep,
}: {
  label: string;
  submit: string;
  danger?: boolean;
  onPassword: (password: string) => Promise<void>;
  /** The way out. */
  keep?: string;
}) {
  const t = useTranslations('fields');
  const { run, busy, error } = useAction();
  const [password, setPassword] = useState('');
  const [missing, setMissing] = useState(false);
  return (
    <form
      method="post"
      noValidate
      className="mt-5 max-w-md space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMissing(!password);
        if (password) void run(() => onPassword(password));
      }}
    >
      <PasswordField
        label={label}
        autoComplete="current-password"
        value={password}
        error={missing && !password ? t('passwordRequired') : undefined}
        onChange={(event) => setPassword(event.target.value)}
      />
      <Failure error={error} />
      <div className="flex flex-wrap gap-3">
        {keep && (
          <Link href="/profile" className={buttonClass('primary', 'lg')}>
            {keep}
          </Link>
        )}
        <Button type="submit" size="lg" variant={danger ? 'danger' : 'primary'} busy={busy}>
          {submit}
        </Button>
      </div>
    </form>
  );
}

export function DeleteAccount() {
  const t = useTranslations('deleteAccount');
  return (
    <PasswordForm
      danger
      label={t('password')}
      submit={t('confirm')}
      keep={t('keep')}
      onPassword={async (password) => {
        await api('POST', 'members/me/delete', { body: { password } });
        window.location.assign('/login');
      }}
    />
  );
}

export function DownloadData() {
  const t = useTranslations();
  const toast = useToast();
  return (
    <PasswordForm
      label={t('myData.password')}
      submit={t('myData.make')}
      onPassword={async (password) => {
        const data = await api<MyData>('POST', 'members/me/export', { body: { password } });
        const url = URL.createObjectURL(new Blob([myDataHtml(data, t)], { type: 'text/html' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `sportex-my-data-${data.createdAt.slice(0, 10)}.html`;
        link.click();
        URL.revokeObjectURL(url);
        toast(t('myData.ready'));
      }}
    />
  );
}
