import { getTranslations } from 'next-intl/server';
import { TimesPicker } from '@/components/member/court-times';
import { Photo } from '@/components/photo';
import { ButtonLink } from '@/components/ui/button';
import { Card, Facts, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('book.title');

export default async function CourtPage({ params }: PageProps<'/book/[court]'>) {
  const actor = await requireRole('MEMBER');
  const { court, days } = await orNotFound(services().bookings.times(actor, (await params).court));
  const t = await getTranslations();
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('book.title'), href: '/book' },
        ]}
        title={court.name}
      >
        <ButtonLink href="/book" variant="outline">
          ‹ {t('book.allFacilities')}
        </ButtonLink>
      </PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-[380px_1fr]">
        <div className="overflow-hidden rounded-card border border-border bg-white shadow-card">
          <Photo
            id={court.imageId}
            loading="eager"
            sizes="(min-width: 1024px) 380px, 100vw"
            className="aspect-video w-full"
          />
          <div className="p-5">
            <h2 className="mb-3 text-lg font-bold">{t('book.yourBooking')}</h2>
            <Facts
              items={[
                [t('book.filter'), court.sport],
                [t('book.surface'), court.surface],
                [t('book.playersLabel'), court.players],
                [t('book.price'), t('book.perHour', { price: money(court.pricePiastres) })],
                [t('book.deposit'), t('book.perHour', { price: money(court.depositPiastres) })],
              ]}
            />
          </div>
        </div>
        <Card>
          <TimesPicker court={court} days={days} />
        </Card>
      </div>
    </>
  );
}
