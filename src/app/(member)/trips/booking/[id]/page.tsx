import { getTranslations } from 'next-intl/server';
import { Photo } from '@/components/photo';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Chip, Facts, Notice, PageHead, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { tripDays } from '@/lib/trips';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import type { TripBooking } from '@/shared';

export const generateMetadata = titled('tripBooked.manage');

const tones: Record<TripBooking['status'], Tone> = {
  CONFIRMED: 'lime',
  PENDING_PAYMENT: 'amber',
  CANCELLED: 'red',
  EXPIRED: 'grey',
};

export default async function TripBookingPage({ params }: PageProps<'/trips/booking/[id]'>) {
  const actor = await requireRole('MEMBER');
  const booking = await orNotFound(services().trips.get(actor, (await params).id));
  const t = await getTranslations();
  const { trip, status, refund, payment } = booking;
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  const price = money(booking.totalPiastres);
  const paid = payment?.status === 'SUCCEEDED';
  return (
    <>
      <PageHead
        trail={[{ label: t('trips.title'), href: '/trips' }]}
        title={t(status === 'CANCELLED' ? 'tripBooked.cancelledTitle' : 'tripBooked.manage')}
        subtitle={t('tripBooked.reference', { reference: booking.reference })}
      >
        <ButtonLink href="/services" variant="outline">
          ‹ {t('tripBooked.back')}
        </ButtonLink>
      </PageHead>
      <div className="overflow-hidden rounded-card border border-border bg-white shadow-card md:grid md:grid-cols-[380px_1fr]">
        <Photo
          id={trip.imageId}
          loading="eager"
          sizes="(min-width: 768px) 380px, 100vw"
          className="aspect-video w-full md:aspect-auto md:h-full"
        />
        <div className="space-y-5 p-5 sm:p-7">
          <div>
            <Chip tone={tones[status]}>{t(`tripBooked.status.${status}`)}</Chip>
            <h2 className="mt-2 text-2xl font-bold">{trip.title}</h2>
          </div>
          <Facts
            items={[
              [t('trips.date'), tripDays(trip)],
              [t('trips.departure'), f.moment(trip.startsAt)],
              [t('trips.return'), f.moment(trip.endsAt)],
              [t('trips.meeting'), trip.meetingPoint],
              [
                t('tripBook.passengers'),
                <span key="people" className="block">
                  {booking.passengers.map((person) => (
                    <span key={person.memberNo} className="block">
                      {t('tripBooked.person', { name: person.name, memberNo: person.memberNo })}
                    </span>
                  ))}
                </span>,
              ],
              [t('tripBook.total'), paid ? t('tripBooked.paid', { price }) : price],
            ]}
          />
          {status === 'EXPIRED' && <Notice>{t('tripBooked.expired')}</Notice>}
          {status === 'CANCELLED' && (
            <Notice>
              {refund
                ? t('tripBooked.refund', { price: money(refund.amountPiastres) })
                : paid
                  ? t('tripBooked.noRefund', { price })
                  : t('tripBooked.unpaid')}
            </Notice>
          )}
          <div className="flex flex-wrap gap-3">
            {status === 'PENDING_PAYMENT' && (
              <ButtonLink href={`/trips/checkout?trip=${booking.id}`} size="lg">
                {t('tripBooked.finish')}
              </ButtonLink>
            )}
            <ButtonLink href={`/trips/${trip.id}`} variant="outline" size="lg">
              {t('tripBooked.details')}
            </ButtonLink>
            {booking.canCancel && (
              <ActionButton
                path={`trip-bookings/${booking.id}/cancel`}
                variant="danger-outline"
                size="lg"
                confirm={{
                  title: t('tripBooked.sheet'),
                  text: !paid
                    ? t('tripBooked.unpaid')
                    : booking.refundPiastres
                      ? t('tripBooked.refundAll', { price })
                      : t('tripBooked.refundNone', { price }),
                  yes: t('tripBooked.cancel'),
                  no: t('tripBooked.keep'),
                }}
              >
                {t('tripBooked.cancel')}
              </ActionButton>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
