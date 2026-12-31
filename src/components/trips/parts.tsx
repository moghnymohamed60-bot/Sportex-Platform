import { useTranslations } from 'next-intl';
import { Photo } from '@/components/photo';
import { Chip } from '@/components/ui/parts';
import { FEW_SEATS } from '@/lib/trips';
import type { Trip } from '@/shared';

export function SeatsChip({ left }: { left: number }) {
  const t = useTranslations('trips');
  return (
    <Chip tone={left <= FEW_SEATS ? 'red' : 'lime'}>
      {left === 0 ? t('full') : t(left <= FEW_SEATS ? 'few' : 'seats', { count: left })}
    </Chip>
  );
}

/** The photo above the bill of a trip. */
export const BillPhoto = ({ id }: { id: Trip['imageId'] }) => (
  <Photo
    id={id}
    sizes="(min-width: 1024px) 340px, 100vw"
    className="aspect-video w-full rounded-xl"
    loading="eager"
  />
);
