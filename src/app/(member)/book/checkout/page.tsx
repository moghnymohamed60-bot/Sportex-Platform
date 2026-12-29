import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { CourtCheckout } from '@/components/pay/court-checkout';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, Facts, PageHead, Success } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import { createBookingSchema } from '@/shared';

export const generateMetadata = titled('checkout.title');

/** First with a court and hours, then with the booking that holds them until it is paid. */
export default async function CheckoutPage({ searchParams }: PageProps<'/book/checkout'>) {
  const actor = await requireRole('MEMBER');
  const query = await searchParams;
  const { bookings, account } = services();
  const t = await getTranslations();
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  const trail = [
    { label: t('services.title'), href: '/services' },
    { label: t('book.title'), href: '/book' },
  ];

  const held = idOf(query.booking);
  const booking = held ? await orNotFound(bookings.get(actor, held)) : undefined;
  const chosen = createBookingSchema.shape.hours.safeParse(one(query.hours)?.split(','));
  const court =
    booking?.court ??
    (idOf(query.court) && chosen.success
      ? (await orNotFound(bookings.times(actor, idOf(query.court) as string))).court
      : undefined);
  const hours = booking?.hours ?? [...(chosen.data ?? [])].sort();
  const first = hours[0];

  if (!court || !first) {
    return (
      <>
        <PageHead trail={trail} title={t('checkout.title')} />
        <Card>
          <Empty icon="court" title={t('checkout.missing.title')} text={t('checkout.missing.text')}>
            <ButtonLink href="/book">{t('book.title')}</ButtonLink>
          </Empty>
        </Card>
      </>
    );
  }
  const price = court.pricePiastres * hours.length;
  const deposit = court.depositPiastres * hours.length;

  if (booking?.status === 'CANCELLED') redirect(`/bookings/${booking.id}`);
  if (booking?.status === 'EXPIRED') {
    return (
      <>
        <PageHead trail={trail} title={t('checkout.title')} />
        <Card>
          <Empty icon="clock" title={t('checkout.expired.title')} text={t('checkout.expired.text')}>
            <ButtonLink href={`/book/${court.id}`}>{t('checkout.expired.action')}</ButtonLink>
          </Empty>
        </Card>
      </>
    );
  }
  if (booking?.status === 'CONFIRMED') {
    return (
      <Success
        title={t('booked.title')}
        text={t('booked.text')}
        actions={
          <>
            <ButtonLink href={`/bookings/${booking.id}`} size="lg">
              {t('booked.manage')}
            </ButtonLink>
            <ButtonLink href="/services" size="lg" variant="outline">
              {t('booking.back')}
            </ButtonLink>
          </>
        }
      >
        <Card title={court.name}>
          <Facts
            items={[
              [t('checkout.date'), f.longDay(first)],
              [t('checkout.slots'), f.hourRanges(hours)],
              [
                t('checkout.payment'),
                price > deposit
                  ? t('booked.money', { deposit: money(deposit), rest: money(price - deposit) })
                  : t('booked.paid', { deposit: money(deposit) }),
              ],
            ]}
          />
        </Card>
      </Success>
    );
  }

  const bookedBy = booking?.bookedBy ?? (await account.profile(actor));
  return (
    <>
      <PageHead trail={trail} title={t('checkout.title')}>
        {!booking && (
          <ButtonLink href={`/book/${court.id}`} variant="outline">
            ‹ {t('checkout.change')}
          </ButtonLink>
        )}
      </PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title={court.name} className="border-t-8 border-t-lime">
          <Facts
            items={[
              [t('checkout.date'), f.longDay(first)],
              [t('checkout.slots'), f.hourRanges(hours)],
              [
                t('checkout.bookedBy'),
                t('checkout.who', { name: bookedBy.fullName, memberNo: bookedBy.memberNo }),
              ],
              [t('checkout.players'), court.players],
              [
                t('checkout.total'),
                t('checkout.totalValue', { price: money(price), hours: hours.length }),
              ],
              [
                t('checkout.each'),
                // To whole pounds, so that the shares always cover the price.
                t('checkout.about', {
                  price: money(Math.ceil(price / court.players / 100) * 100),
                }),
              ],
            ]}
          />
        </Card>
        <Card title={t('checkout.payment')}>
          <div className="mb-4 rounded-xl bg-tint p-4">
            <p className="text-lg font-bold text-ink">
              {t('checkout.deposit', { price: money(deposit) })}
            </p>
            <p className="text-sm text-steel">
              {price > deposit
                ? t('checkout.rest', { price: money(price - deposit) })
                : t('checkout.restNone')}
            </p>
          </div>
          <CourtCheckout court={court} hours={hours} booking={booking} />
        </Card>
      </div>
    </>
  );
}
