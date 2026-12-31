import { useTranslations } from 'next-intl';
import { Photo } from '@/components/photo';
import { Chip } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { FEW_SEATS, tripDays } from '@/lib/trips';
import type { Trip } from '@/shared';

export function SeatsChip({ left }: { left: number }) {
  const t = useTranslations('trips');
  return (
    <Chip tone={left <= FEW_SEATS ? 'red' : 'lime'}>
      {left === 0 ? t('full') : t(left <= FEW_SEATS ? 'few' : 'seats', { count: left })}
    </Chip>
  );
}

/** What is booked and what it costs. */
export function TripBill({
  trip,
  count,
}: {
  trip: Pick<Trip, 'title' | 'imageId' | 'startsAt' | 'endsAt' | 'pricePiastres'>;
  count: number;
}) {
  const t = useTranslations();
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  return (
    <div className="space-y-4">
      <Photo
        id={trip.imageId}
        sizes="(min-width: 1024px) 340px, 100vw"
        className="aspect-video w-full rounded-xl"
        loading="eager"
      />
      <div>
        <h2 className="text-lg font-bold">{trip.title}</h2>
        <p className="text-sm text-steel">{tripDays(trip)}</p>
      </div>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-steel">{t('tripBook.passengers')}</dt>
          <dd className="font-semibold">
            {t('tripBook.each', { count, price: money(trip.pricePiastres) })}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-steel">{t('tripBook.fee')}</dt>
          <dd className="font-semibold">{money(0)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3">
          <dt className="font-bold">{t('tripBook.total')}</dt>
          <dd className="text-2xl font-bold text-ink">
            <output>{money(trip.pricePiastres * count)}</output>
          </dd>
        </div>
      </dl>
      <p className="text-xs text-steel">{t('tripBook.full')}</p>
    </div>
  );
}
