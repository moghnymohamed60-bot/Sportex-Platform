'use client';
import { useTranslations } from 'next-intl';
import { PayPanel } from '@/components/pay/panel';
import { pounds } from '@/lib/format';
import type { TripBooking } from '@/shared';

/** Pays for the people who were chosen, or for seats that are already held. */
export function TripPay({
  tripId,
  passengers,
  pricePiastres,
  booking,
  disabled,
}: {
  tripId: string;
  /** Member numbers. */
  passengers: string[];
  pricePiastres: number;
  booking?: Pick<TripBooking, 'id' | 'payment'>;
  disabled?: boolean;
}) {
  const t = useTranslations('tripBook');
  const price = `EGP ${pounds(pricePiastres * passengers.length)}`;
  return (
    <PayPanel
      order={booking}
      create={{
        path: `trips/${tripId}/bookings`,
        body: (method) => ({ passengers, method }),
      }}
      payPath={(id) => `trip-bookings/${id}/pay`}
      waitingPage={(id) => `/trips/checkout?trip=${id}`}
      label={t('confirm', { price })}
      waiting={t('waiting')}
      failed={{
        card: { title: t('card.title'), text: t('card.text') },
        failed: { title: t('failed.title'), text: t('failed.text') },
      }}
      leave={
        booking && {
          path: `trip-bookings/${booking.id}/cancel`,
          label: t('card.leave'),
          then: `/trips/${tripId}`,
        }
      }
      disabled={disabled}
    />
  );
}
