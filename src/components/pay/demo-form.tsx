'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { TextField } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';

const cards = [
  ['approved', '4242 4242 4242 4242'],
  ['declined', '4000 0000 0000 0002'],
] as const;

export function DemoForm({
  id,
  secret,
  wallet,
  price,
}: {
  id: string;
  /** From the link. It proves that this person may see the payment. */
  secret: string;
  wallet: boolean;
  price: string;
}) {
  const t = useTranslations('demoPay');
  const { run, busy, error } = useAction();
  const [values, setValues] = useState({ number: '', expiry: '', cvc: '', phone: '' });
  const field = (name: keyof typeof values) => ({
    label: t(name),
    value: values[name],
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    dir: 'ltr' as const,
    onChange: (event: { target: { value: string } }) =>
      setValues({ ...values, [name]: event.target.value }),
  });
  const send = (action: 'pay' | 'cancel') =>
    run(async () => {
      const { next } = await api<{ next: string }>(
        'POST',
        `payments/demo/${id}?key=${encodeURIComponent(secret)}`,
        { body: { action, ...values } },
      );
      window.location.assign(next);
    });
  return (
    <form
      className="space-y-4"
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void send('pay');
      }}
    >
      {wallet ? (
        <TextField {...field('phone')} hint={t('wallet')} />
      ) : (
        <>
          <div className="rounded-xl bg-bg p-4 text-sm">
            <p className="font-bold">{t('cards')}</p>
            <p className="text-slate">{t('any')}</p>
            <ul>
              {cards.map(([kind, number]) => (
                <li key={kind} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span dir="ltr" className="font-mono">
                      {number}
                    </span>{' '}
                    ({t(kind)})
                  </span>
                  <Button
                    variant="quiet"
                    className="px-2"
                    aria-label={`${t('fill')}: ${t(kind)}`}
                    onClick={() => setValues({ ...values, number, expiry: '12/30', cvc: '123' })}
                  >
                    {t('fill')}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <TextField {...field('number')} maxLength={24} />
          <div className="grid grid-cols-2 gap-4">
            <TextField {...field('expiry')} placeholder={t('expiryHint')} maxLength={7} />
            <TextField {...field('cvc')} maxLength={4} />
          </div>
        </>
      )}
      <Failure error={error} />
      <Button type="submit" size="cta" className="w-full" busy={busy}>
        {t('pay', { price })}
      </Button>
      <Button
        variant="outline"
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={() => void send('cancel')}
      >
        {t('cancel')}
      </Button>
    </form>
  );
}
