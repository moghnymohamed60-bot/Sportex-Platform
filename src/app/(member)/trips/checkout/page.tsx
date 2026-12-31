import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { TripBill } from '@/components/trips/bill';
import { BillPhoto } from '@/components/trips/parts';
import { TripPay } from '@/components/trips/trip-pay';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, Facts, PageHead, Success } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { tripDays } from '@/lib/trips';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('tripBook.title');

/** The seats that are held until the money arrives. */
export default async function TripCheckoutPage({ searchParams }: PageProps<'/trips/checkout'>) {
  const actor = await requireRole('MEMBER');
  const id = idOf((await searchParams).trip);
  if (!id) redirect('/trips');
  const booking = await orNotFound(services().trips.get(actor, id));
  const t = await getTranslations();
  const { trip, passengers, status } = booking;
  const head = (
    <PageHead
      trail={[
        { label: t('trips.title'), href: '/trips' },
        { label: trip.title, href: `/trips/${trip.id}` },
      ]}
      title={t('tripBook.title')}
    />
  );
  if (status === 'CANCELLED') redirect(`/trips/booking/${booking.id}`);
  if (status === 'EXPIRED') {
    return (
      <>
        {head}
        <Card>
          <Empty icon="clock" title={t('tripBook.expired.title')} text={t('tripBook.expired.text')}>
            <ButtonLink href={`/trips/${trip.id}/book`}>{t('tripBook.expired.action')}</ButtonLink>
          </Empty>
        </Card>
      </>
    );
  }
  const list = (
    <ul className="divide-y divide-border text-sm">
      {passengers.map((person) => (
        <li key={person.memberNo} className="py-2.5 font-semibold">
          {t('tripBooked.person', { name: person.name, memberNo: person.memberNo })}
        </li>
      ))}
    </ul>
  );
  if (status === 'CONFIRMED') {
    return (
      <Success
        tone="lime"
        title={t('tripBooked.title')}
        text={t('tripBooked.reference', { reference: booking.reference })}
        actions={
          <>
            <ButtonLink href="/services" size="lg">
              {t('tripBooked.back')}
            </ButtonLink>
            <ButtonLink href="/trips" size="lg" variant="outline">
              {t('tripBooked.all')}
            </ButtonLink>
          </>
        }
      >
        <Card title={trip.title} note={tripDays(trip)}>
          <Facts
            items={[
              [t('trips.departure'), f.moment(trip.startsAt)],
              [t('trips.meeting'), trip.meetingPoint],
              [
                t('tripBook.total'),
                t('tripBooked.paid', {
                  price: t('common.money', { amount: f.pounds(booking.totalPiastres) }),
                }),
              ],
            ]}
          />
          <h3 className="mt-5 font-bold">{t('tripBook.passengers')}</h3>
          {list}
        </Card>
      </Success>
    );
  }
  return (
    <>
      {head}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_390px]">
        <Card title={t('tripBook.passengers')}>{list}</Card>
        <Card>
          <TripBill trip={trip} count={passengers.length} photo={<BillPhoto id={trip.imageId} />} />
          <div className="mt-4">
            <TripPay
              tripId={trip.id}
              passengers={passengers.map((person) => person.memberNo)}
              pricePiastres={trip.pricePiastres}
              booking={booking}
            />
          </div>
        </Card>
      </div>
    </>
  );
}
