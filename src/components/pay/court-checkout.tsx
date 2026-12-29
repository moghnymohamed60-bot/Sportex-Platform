'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Stepper, Switch } from '@/components/ui/field';
import { pounds } from '@/lib/format';
import type { Booking, Court } from '@/shared';
import { PayPanel } from './panel';

/** Pays the deposit of a court that is chosen, or already held. */
export function CourtCheckout({
  court,
  hours,
  booking,
}: {
  court: Court;
  hours: string[];
  booking?: Pick<Booking, 'id' | 'payment' | 'openSpots'>;
}) {
  const t = useTranslations('checkout');
  const [spots, setSpots] = useState(booking?.openSpots ?? 0);
  const deposit = `EGP ${pounds(court.depositPiastres * hours.length)}`;
  return (
    <PayPanel
      order={booking}
      create={{
        path: 'bookings',
        body: (method) => ({ courtId: court.id, hours, method, openSpots: spots }),
      }}
      payPath={(id) => `bookings/${id}/pay`}
      waitingPage={(id) => `/book/checkout?booking=${id}`}
      label={t('pay', { price: deposit })}
      waiting={t('waiting')}
      failed={{
        card: { title: t('card.title'), text: t('card.text') },
        failed: { title: t('failed.title'), text: t('failed.text') },
      }}
      leave={
        booking && {
          path: `bookings/${booking.id}/cancel`,
          label: t('card.leave'),
          then: `/book/${court.id}`,
        }
      }
    >
      <div className="rounded-xl bg-bg px-4 py-2">
        <Switch
          label={t('more')}
          text={t('moreText')}
          checked={spots > 0}
          // The places are part of the booking, which is already held.
          disabled={Boolean(booking) || court.players < 2}
          onChange={(on) => setSpots(on ? 1 : 0)}
        />
        {spots > 0 && !booking && (
          <div className="pb-2">
            <Stepper
              label={t('spots')}
              value={spots}
              min={1}
              max={court.players - 1}
              less={t('fewer')}
              more={t('extra')}
              onChange={setSpots}
            />
          </div>
        )}
      </div>
      <p className="text-xs text-steel">{t('cancelFree')}</p>
    </PayPanel>
  );
}
