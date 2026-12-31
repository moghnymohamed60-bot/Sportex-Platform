'use client';
import { useTranslations } from 'next-intl';
import { renewalMethods, type CreateRenewalInput, type Renewal } from '@/shared';
import { PayPanel } from './panel';

export function RenewalCheckout({
  items,
  renewal,
  price,
}: {
  items: CreateRenewalInput['items'];
  renewal?: Pick<Renewal, 'id' | 'payment'>;
  price: string;
}) {
  const t = useTranslations('renew');
  return (
    <PayPanel
      order={renewal}
      create={{ path: 'renewals', body: (method) => ({ items, method }) }}
      payPath={(id) => `renewals/${id}/pay`}
      waitingPage={(id) => `/membership/checkout?renewal=${id}`}
      methods={
        // Somebody who chose the desk comes back here to pay online after all.
        renewal?.payment?.method === 'AT_CLUB' ? ['CARD', 'WALLET'] : [...renewalMethods]
      }
      label={t('pay', { price })}
      atClubLabel={t('later')}
      waiting={t('waiting')}
      failed={{
        card: { title: t('card.title'), text: t('card.text') },
        failed: { title: t('failed.title'), text: t('failed.text') },
      }}
    />
  );
}
