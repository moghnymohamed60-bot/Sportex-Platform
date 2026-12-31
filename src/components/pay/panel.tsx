'use client';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { ActionButton } from '@/components/ui/action';
import { Button } from '@/components/ui/button';
import { Failure } from '@/components/ui/failure';
import { Choices } from '@/components/ui/field';
import { Notice } from '@/components/ui/parts';
import { RefreshWhileWaiting } from './refresh';
import { type PayMethod, type PayOptions, usePay } from './use-pay';

interface Props extends PayOptions {
  methods?: PayMethod[];
  /** The text of the button. */
  label: string;
  /** The text of the button when paying at the club. */
  atClubLabel?: string;
  /** Said while the provider has not answered yet. */
  waiting: string;
  /** Said when the payment failed. */
  failed: Record<'card' | 'failed', { title: string; text: string }>;
  /** Gives up what is held. */
  leave?: { path: string; label: string; then: string };
  disabled?: boolean;
  /** Between the ways to pay and the button. */
  children?: ReactNode;
}

/** The way to pay, what happened to the last try, and the button. */
export function PayPanel({
  methods = ['CARD', 'WALLET'],
  label,
  atClubLabel,
  waiting,
  failed,
  leave,
  disabled,
  children,
  ...order
}: Props) {
  const t = useTranslations();
  const last = order.order?.payment;
  const [method, setMethod] = useState<PayMethod>(
    last && methods.includes(last.method) ? last.method : (methods[0] ?? 'CARD'),
  );
  const { pay, busy, error } = usePay(order);
  const pending = last?.status === 'PENDING' && last.method !== 'AT_CLUB';
  const problem =
    last?.status === 'FAILED'
      ? failed[last.failure === 'CARD_INVALID' ? 'card' : 'failed']
      : undefined;
  return (
    <div className="space-y-4">
      {pending && <RefreshWhileWaiting />}
      <div role="status">{pending && <Notice>{waiting}</Notice>}</div>
      {problem && !busy && (
        <div role="alert">
          <Notice tone="red">
            <p className="font-bold">{problem.title}</p>
            <p>{problem.text}</p>
          </Notice>
        </div>
      )}
      <Choices
        label={t('renew.method')}
        value={method}
        onChange={setMethod}
        columns="grid-cols-1 sm:grid-cols-2"
        options={methods.map((value) => ({ value, label: t(`renew.${value}`) }))}
      />
      {method !== 'AT_CLUB' && <p className="text-xs text-steel">{t('checkout.secure')}</p>}
      {children}
      <Failure error={error} />
      <Button
        size="cta"
        className="w-full"
        busy={busy}
        disabled={disabled}
        onClick={() => void pay(method)}
      >
        {method === 'AT_CLUB'
          ? atClubLabel
          : pending && last.method === method
            ? t('checkout.goOn')
            : label}
      </Button>
      {leave && (
        <ActionButton
          path={leave.path}
          then={leave.then}
          variant="outline"
          size="lg"
          className="w-full"
        >
          {leave.label}
        </ActionButton>
      )}
    </div>
  );
}
