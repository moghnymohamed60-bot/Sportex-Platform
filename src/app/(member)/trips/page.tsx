import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Photo } from '@/components/photo';
import { SeatsChip } from '@/components/trips/parts';
import { Card, Chip, Empty, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { tripDays, tripLength } from '@/lib/trips';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('trips.title');

export default async function TripsPage() {
  const actor = await requireRole('MEMBER');
  const [t, { items }] = await Promise.all([getTranslations(), services().trips.list(actor)]);
  return (
    <>
      <PageHead
        trail={[{ label: t('services.title'), href: '/services' }]}
        title={t('trips.title')}
        subtitle={t('trips.subtitle')}
      />
      {!items.length && (
        <Card>
          <Empty icon="bus" title={t('trips.empty')} text={t('trips.emptyText')} />
        </Card>
      )}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((trip, index) => (
          <li key={trip.id}>
            <Link
              href={trip.bookingId ? `/trips/booking/${trip.bookingId}` : `/trips/${trip.id}`}
              className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white shadow-card hover:border-blue"
            >
              <Photo
                id={trip.imageId}
                loading={index < 3 ? 'eager' : 'lazy'}
                sizes="(min-width: 1024px) 354px, (min-width: 640px) 50vw, 100vw"
                className="aspect-[16/10] w-full"
              />
              <span className="flex grow flex-col p-5">
                <span className="text-lg font-bold">{trip.title}</span>
                <span className="text-sm text-steel">
                  {f.dots(tripDays(trip), t('trips.days', { count: tripLength(trip) }))}
                </span>
                <span className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                  <span>
                    <span className="text-lg font-bold text-ink">
                      {t('common.money', { amount: f.pounds(trip.pricePiastres) })}
                    </span>{' '}
                    <span className="text-xs text-steel">{t('trips.person')}</span>
                  </span>
                  {trip.going ? (
                    <Chip tone="navy">✓ {t('trips.going')}</Chip>
                  ) : (
                    <SeatsChip left={trip.seatsLeft} />
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
