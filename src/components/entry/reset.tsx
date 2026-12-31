'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { TextField } from '@/components/ui/field';
import { api, ApiError } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { emailSchema } from '@/shared';
import { NewPassword } from './new-password';
import { useNewPassword } from './use-new-password';

function Head({ title, text }: { title: string; text: string }) {
  const t = useTranslations('reset');
  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-ink uppercase">{t('eyebrow')}</p>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-sm">{text}</p>
    </div>
  );
}

/** Says the same thing whether or not the account exists. */
export function ForgotPassword() {
  const t = useTranslations();
  const { run, busy, error } = useAction();
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [sent, setSent] = useState(false);
  const back = (
    <ButtonLink href="/login" variant="outline" size="lg">
      {t('reset.backToLogin')}
    </ButtonLink>
  );
  if (sent) {
    return (
      <div className="space-y-5">
        <Head title={t('reset.sentTitle')} text={t('reset.sentBody')} />
        <p className="text-sm text-steel">{t('reset.expiry')}</p>
        <p className="text-xs text-steel">{t('reset.privacy')}</p>
        <div className="flex flex-wrap gap-3">
          {back}
          <Button variant="quiet" onClick={() => setSent(false)}>
            {t('reset.tryAnother')}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const valid = emailSchema.safeParse(email).success;
        setInvalid(!valid);
        if (!valid) return;
        const body = { email: email.trim() };
        if (await run(() => api('POST', 'auth/forgot-password', { body }))) setSent(true);
      }}
    >
      <Head title={t('reset.forgotTitle')} text={t('reset.forgotBody')} />
      <TextField
        label={t('reset.email')}
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={invalid ? t('fields.emailInvalid') : undefined}
      />
      <Failure error={error} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" busy={busy}>
          {t('reset.send')}
        </Button>
        {back}
      </div>
    </form>
  );
}

export function ResetPassword({ token }: { token: string }) {
  const t = useTranslations();
  const { run, busy, error } = useAction();
  const [done, setDone] = useState(false);
  const form = useNewPassword();
  const expired = !token || (error instanceof ApiError && error.code === 'NOT_FOUND');

  if (done) {
    return (
      <div className="space-y-5">
        <Head title={t('reset.doneTitle')} text={t('reset.doneBody')} />
        <ButtonLink href="/login" size="lg">
          {t('signup.toLogin')}
        </ButtonLink>
      </div>
    );
  }
  if (expired) {
    return (
      <div className="space-y-5">
        <Head title={t('reset.expiredTitle')} text={t('reset.expiredBody')} />
        <ButtonLink href="/forgot-password" size="lg">
          {t('reset.newLink')}
        </ButtonLink>
      </div>
    );
  }
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={form.handleSubmit(async ({ password }) => {
        const body = { token, password };
        if (await run(() => api('POST', 'auth/reset-password', { body }))) setDone(true);
      })}
    >
      <h1 className="text-2xl font-bold">{t('reset.newTitle')}</h1>
      <NewPassword form={form} />
      <Failure error={error} />
      <Button type="submit" size="lg" busy={busy}>
        {t('reset.save')}
      </Button>
    </form>
  );
}
