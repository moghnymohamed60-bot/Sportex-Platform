'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { TextField } from '@/components/ui/field';
import { useAction } from '@/lib/use-action';

/** The six digits from an email. */
export function CodeForm({
  title,
  text,
  submit,
  onCode,
  onResend,
  back,
}: {
  title: string;
  text: string;
  submit: string;
  onCode: (code: string) => Promise<unknown>;
  onResend?: () => Promise<unknown>;
  back: { label: string; onClick: () => void };
}) {
  const t = useTranslations();
  const { run, busy, error } = useAction();
  const [code, setCode] = useState('');
  const [missing, setMissing] = useState(false);
  const [resent, setResent] = useState(false);
  return (
    <form
      method="post"
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        const complete = /^\d{6}$/.test(code);
        setMissing(!complete);
        if (complete) void run(() => onCode(code));
      }}
    >
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-steel">{text}</p>
      </div>
      <TextField
        label={t('fields.code')}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
        error={missing ? t('code.required') : undefined}
      />
      <Failure error={error} />
      <Button type="submit" size="cta" className="w-full" busy={busy}>
        {submit}
      </Button>
      <div className="flex flex-wrap justify-center gap-x-4">
        {onResend && (
          <Button
            variant="quiet"
            onClick={async () => setResent(Boolean(await run(onResend)))}
            disabled={busy}
          >
            {t('code.resend')}
          </Button>
        )}
        <Button variant="quiet" onClick={back.onClick}>
          {back.label}
        </Button>
      </div>
      <p role="status" className="text-center text-sm text-lime-dark">
        {resent && t('code.resent')}
      </p>
    </form>
  );
}
