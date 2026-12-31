import { getTranslations } from 'next-intl/server';
import { Photo } from '@/components/photo';
import { SeatsChip } from '@/components/trips/parts';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icon-names';
import { Card, IconTile, Notice, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { tripDays, tripLength } from '@/lib/trips';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import { tripRefundable } from '@/shared';

export const generateMetadata = titled('trips.title');

export default async function TripPage({ params }: PageProps<'/trips/[id]'>) {
  const actor = await requireRole('MEMBER');
  const trip = await orNotFound(services().trips.details(actor, (await params).id));
  const t = await getTranslations();
  const facts: [IconName, string, string][] = [
    [
      'calendar',
      t('trips.date'),
      f.dots(tripDays(trip), t('trips.days', { count: tripLength(trip) })),
    ],
    ['bus', t('trips.departure'), f.moment(trip.startsAt)],
    ['return', t('trips.return'), f.moment(trip.endsAt)],
    ['pin', t('trips.meeting'), trip.meetingPoint],
  ];
  const left = trip.startsAt <= trip.now;
  const refundable = tripRefundable({ startsAt: new Date(trip.startsAt), now: new Date(trip.now) });
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('trips.title'), href: '/trips' },
        ]}
        title={trip.title}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-5">
          <Photo
            id={trip.imageId}
            loading="eager"
            sizes="(min-width: 1024px) 720px, 100vw"
            className="aspect-[16/9] w-full rounded-card"
          />
          <Card title={t('trips.about')}>
            <p className="mb-5">{trip.summary}</p>
            <dl className="grid gap-4 sm:grid-cols-2">
              {facts.map(([icon, label, value]) => (
                <div key={label} className="flex items-center gap-3">
                  <IconTile icon={icon} />
                  <div>
                    <dt className="text-xs text-steel">{label}</dt>
                    <dd className="text-sm font-semibold">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </Card>
          {trip.included.length > 0 && (
            <Card title={t('trips.included')}>
              <ul className="grid gap-3 text-sm sm:grid-cols-2">
                {trip.included.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <Icon name="check" className="size-5 text-lime-dark" />
                    {line}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {trip.gallery.length > 0 && (
            <section aria-labelledby="gallery">
              <h2 id="gallery" className="mb-3 text-lg font-bold">
                {t('trips.gallery')}
              </h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {trip.gallery.map((id) => (
                  <li key={id}>
                    <Photo
                      id={id}
                      sizes="(min-width: 640px) 240px, 50vw"
                      className="aspect-4/3 w-full rounded-xl"
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <Card className="lg:sticky lg:top-24">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-steel">{t('trips.price')}</p>
              <p className="text-3xl font-bold text-ink">
                {t('common.money', { amount: f.pounds(trip.pricePiastres) })}
              </p>
            </div>
            <SeatsChip left={trip.seatsLeft} />
          </div>
          <div className="my-5 rounded-xl bg-tint p-4 text-sm">
            <p className="font-bold text-ink">{t('trips.friends')}</p>
            <p>{t('trips.friendsText')}</p>
          </div>
          <div className="space-y-3">
            {left && <Notice>{t('trips.left')}</Notice>}
            {trip.bookingId && (
              <ButtonLink href={`/trips/booking/${trip.bookingId}`} size="lg" className="w-full">
                {t('trips.mine')}
              </ButtonLink>
            )}
            {!left && trip.seatsLeft > 0 && (
              <ButtonLink
                href={`/trips/${trip.id}/book`}
                size={trip.going ? 'lg' : 'cta'}
                variant={trip.going ? 'outline' : 'primary'}
                className="w-full"
              >
                {t(trip.going ? 'trips.more' : 'trips.book')}
              </ButtonLink>
            )}
          </div>
          {!left && (
            <p className="mt-4 text-center text-xs text-steel">
              {t(refundable ? 'trips.policy' : 'trips.policyLate')}
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
