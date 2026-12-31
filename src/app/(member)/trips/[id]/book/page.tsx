import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { TripBookForm } from '@/components/trips/book-form';
import { BillPhoto } from '@/components/trips/parts';
import { PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('tripBook.title');

export default async function BookTripPage({ params }: PageProps<'/trips/[id]/book'>) {
  const actor = await requireRole('MEMBER');
  const { trips, family } = services();
  const trip = await orNotFound(trips.details(actor, (await params).id));
  if (trip.startsAt <= trip.now || !trip.seatsLeft) redirect(`/trips/${trip.id}`);
  const [t, { people }] = await Promise.all([getTranslations(), family.list(actor)]);
  return (
    <>
      <PageHead
        trail={[
          { label: t('trips.title'), href: '/trips' },
          { label: trip.title, href: `/trips/${trip.id}` },
        ]}
        title={t('tripBook.title')}
        subtitle={trip.title}
      />
      <TripBookForm trip={trip} people={people} photo={<BillPhoto id={trip.imageId} />} />
    </>
  );
}
