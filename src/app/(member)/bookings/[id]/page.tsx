import { getTranslations } from 'next-intl/server';
import { Photo } from '@/components/photo';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Facts, Notice, PageHead, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import type { Booking } from '@/shared';

export const generateMetadata = titled('booking.title');

const tones: Record<Booking['status'], Tone> = {
  CONFIRMED: 'lime',
  PENDING_PAYMENT: 'amber',
  CANCELLED: 'red',
  EXPIRED: 'grey',
};
const DAY = 24 * 60 * 60_000;

export default async function BookingPage({ params }: PageProps<'/bookings/[id]'>) {
  const actor = await requireRole('MEMBER');
  const booking = await orNotFound(services().bookings.get(actor, (await params).id));
  const t = await getTranslations();
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  const { court, hours, status, payment, refund } = booking;
  const first = hours[0] ?? booking.now;
  const deposit = money(booking.depositPiastres);
  const paid = payment?.status === 'SUCCEEDED';
  const soon = Date.parse(first) - Date.parse(booking.now) < DAY;
  const policy = !paid
    ? t('booking.nothingPaid')
    : booking.refundPiastres
      ? t(soon ? 'booking.policySoon' : 'booking.policy', { deposit })
      : t('booking.late', { deposit });
  return (
    <>
      <PageHead
        trail={[{ label: t('payments.title'), href: '/payments' }]}
        title={t(status === 'CANCELLED' ? 'booking.cancelledTitle' : 'booking.title')}
      >
        <ButtonLink href="/services" variant="outline">
          ‹ {t('booking.back')}
        </ButtonLink>
      </PageHead>
      <div className="overflow-hidden rounded-card border border-border bg-white shadow-card md:grid md:grid-cols-[380px_1fr]">
        <Photo
          id={court.imageId}
          loading="eager"
          sizes="(min-width: 768px) 380px, 100vw"
          className="aspect-video w-full md:aspect-auto md:h-full"
        />
        <div className="space-y-5 p-5 sm:p-7">
          <div>
            <Chip tone={tones[status]}>{t(`booking.status.${status}`)}</Chip>
            <h2 className="mt-2 text-2xl font-bold">{court.name}</h2>
          </div>
          <Facts
            items={[
              [t('checkout.date'), f.longDay(first)],
              [t('checkout.slots'), f.hourRanges(hours)],
              [
                t('checkout.bookedBy'),
                t('checkout.who', {
                  name: booking.bookedBy.fullName,
                  memberNo: booking.bookedBy.memberNo,
                }),
              ],
              [t('checkout.total'), money(booking.pricePiastres)],
              [
                t('checkout.payment'),
                !paid
                  ? t('booking.unpaid', { deposit })
                  : status === 'CONFIRMED'
                    ? t('booking.money', {
                        deposit,
                        rest: money(booking.pricePiastres - booking.depositPiastres),
                      })
                    : t('booked.paid', { deposit }),
              ],
              [
                t('checkout.spots'),
                status === 'CONFIRMED' &&
                  booking.openSpots > 0 &&
                  t('booking.open', { count: booking.openSpots - booking.joined.length }),
              ],
              [
                t('book.openGames'),
                booking.joined.length > 0 &&
                  t('booking.joined', { names: booking.joined.join(', ') }),
              ],
            ]}
          />
          {status === 'EXPIRED' && <Notice>{t('booking.expiredText')}</Notice>}
          {status === 'CANCELLED' && (
            <Notice>
              {t('booking.free')}{' '}
              {refund
                ? t(`booking.refund${payment?.method ?? 'CARD'}`, {
                    amount: money(refund.amountPiastres),
                  })
                : paid && t('booking.noRefund', { deposit })}
            </Notice>
          )}
          <div className="flex flex-wrap gap-3">
            {status === 'PENDING_PAYMENT' && (
              <ButtonLink href={`/book/checkout?booking=${booking.id}`} size="lg">
                {t('booking.finish')}
              </ButtonLink>
            )}
            {booking.canCancel && (
              <ActionButton
                path={`bookings/${booking.id}/cancel`}
                variant="danger-outline"
                size="lg"
                confirm={{
                  title: t('booking.sheet'),
                  text: policy,
                  yes: t('booking.cancel'),
                  no: t('booking.keep'),
                }}
              >
                {t('booking.cancel')}
              </ActionButton>
            )}
            <ButtonLink href="/book" variant="outline" size="lg">
              {t('booking.another')}
            </ButtonLink>
          </div>
        </div>
      </div>
    </>
  );
}
