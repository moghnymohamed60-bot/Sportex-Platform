'use client';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import type { PaymentAttempt } from '@/shared';

export type PayMethod = PaymentAttempt['method'];
export interface Order {
  id: string;
  payment: PaymentAttempt | null;
}

export interface PayOptions {
  /** What is already held or ordered. */
  order?: Order;
  create?: { path: string; body: (method: PayMethod) => unknown };
  payPath: (id: string) => string;
  /** The page that waits for the money. */
  waitingPage: (id: string) => string;
}

/** Starts a payment and goes to the page of the provider, for courts, trips and renewals. */
export function usePay({ order, create, payPath, waitingPage }: PayOptions) {
  const router = useRouter();
  const { run, busy, error } = useAction();
  // The same try keeps its key, so asking again after a lost answer never pays twice.
  const attempt = useRef({ id: '', key: '' });

  const pay = async (method: PayMethod) => {
    const open = order?.payment;
    if (open?.status === 'PENDING' && open.method === method && open.checkoutUrl) {
      window.location.assign(open.checkoutUrl);
      return;
    }
    const body = order ? { method } : create?.body(method);
    const id = JSON.stringify(body);
    if (attempt.current.id !== id) attempt.current = { id, key: crypto.randomUUID() };
    const result = await run(() =>
      api<Order>('POST', order ? payPath(order.id) : (create?.path ?? ''), {
        body,
        key: attempt.current.key,
      }),
    );
    if (!result) return;
    attempt.current = { id: '', key: '' };
    const next = result.data;
    const url = next.payment?.checkoutUrl;
    if (url) {
      // Going back from the provider's page then finds what is already held.
      window.history.replaceState(null, '', waitingPage(next.id));
      window.location.assign(url);
    } else {
      router.replace(waitingPage(next.id));
      router.refresh();
    }
  };
  return { pay, busy, error };
}
