'use client';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { PasswordField, TextField } from '@/components/ui/field';
import { api } from '@/lib/api';
import { afterLogin } from '@/lib/areas';
import { schemaResolver } from '@/lib/form';
import { useAction } from '@/lib/use-action';
import { type LoginInput, loginSchema, type SessionUser } from '@/shared';
import { CodeForm } from './code-form';

type Outcome = { user: SessionUser } | { loginId: string; email: string };

/** Members and staff log in the same way. The account decides the role. */
export function LoginForm({ staff, next }: { staff?: boolean; next?: string }) {
  const t = useTranslations();
  const { run, busy, error } = useAction();
  const [waiting, setWaiting] = useState<{ loginId: string; email: string } | null>(null);
  const form = useForm<LoginInput, unknown, LoginInput>({
    defaultValues: { email: '', password: '' },
    resolver: schemaResolver(loginSchema, (field) =>
      t(field === 'email' ? 'fields.emailInvalid' : 'fields.passwordRequired'),
    ),
  });
  const { errors } = form.formState;

  const enter = (user: SessionUser) => window.location.assign(afterLogin(user.role, next));

  if (waiting) {
    return (
      <CodeForm
        title={t('login.codeStep')}
        text={t('entry.codeSent', { email: waiting.email })}
        submit={t('login.submit')}
        onCode={async (code) => {
          const { user } = await api<{ user: SessionUser }>('POST', 'auth/login/code', {
            body: { loginId: waiting.loginId, code },
          });
          enter(user);
        }}
        back={{ label: t('entry.startOver'), onClick: () => setWaiting(null) }}
      />
    );
  }

  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={form.handleSubmit(async (body) => {
        const result = await run(() => api<Outcome>('POST', 'auth/login', { body }));
        if (!result) return;
        if ('loginId' in result.data) setWaiting(result.data);
        else enter(result.data.user);
      })}
    >
      <TextField
        label={t(staff ? 'entry.staffEmail' : 'fields.email')}
        placeholder={t(staff ? 'entry.staffEmailPlaceholder' : 'login.email')}
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        error={errors.email?.message}
        {...form.register('email')}
      />
      <PasswordField
        label={t('fields.password')}
        placeholder={t('login.password')}
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register('password')}
      />
      <Failure error={error} />
      <p className="text-end">
        <Link
          href="/forgot-password"
          className="inline-block py-2 text-sm font-semibold text-ink hover:underline"
        >
          {t('login.forgot')}
        </Link>
      </p>
      <Button type="submit" size="cta" className="w-full" busy={busy}>
        {t('login.submit')}
      </Button>
    </form>
  );
}
