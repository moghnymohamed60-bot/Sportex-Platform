import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Bars } from '@/components/member/bars';
import { ButtonLink } from '@/components/ui/button';
import type { IconName } from '@/components/ui/icon-names';
import { Card, Chip, Empty, IconTile, PageHead, Stat } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { PaymentPurpose } from '@/shared';

export const generateMetadata = titled('payments.title');

const icons: Record<PaymentPurpose, IconName> = {
  ACADEMY: 'trophy',
  RENEWAL: 'card',
  GYM: 'pulse',
  BOOKING: 'court',
  TRIP: 'bus',
  VISITOR: 'qr',
};

export default async function PaymentsPage({ searchParams }: PageProps<'/payments'>) {
  const actor = await requireRole('MEMBER');
  const cursor = idOf((await searchParams).after);
  const { payments } = services();
  const [t, summary, page] = await Promise.all([
    getTranslations(),
    payments.summary(actor),
    payments.list(actor, { cursor, limit: 10 }),
  ]);
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  const { months, purposes } = summary;
  const total = purposes.reduce((sum, { totalPiastres }) => sum + totalPiastres, 0);
  const current = f.clubDay(summary.now).slice(0, 7);
  const thisMonth = months.find(({ month }) => month === current)?.totalPiastres ?? 0;
  const highest = Math.max(...months.map(({ totalPiastres }) => totalPiastres), 0);
  const since = [...months].sort((a, b) => a.month.localeCompare(b.month));
  return (
    <>
      <PageHead title={t('payments.title')} subtitle={summary.fullName} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label={t('payments.total')}
          value={money(total)}
          hint={since[0] && t('payments.since', { month: f.monthYear(since[0].month) })}
        />
        <Stat
          label={t('payments.thisMonth')}
          value={money(thisMonth)}
          hint={f.monthYear(current)}
        />
        <Stat label={t('payments.transactions')} value={summary.count} />
      </div>

      {summary.due.length > 0 && (
        <Card title={t('payments.due')} className="mt-5">
          <ul className="divide-y divide-border">
            {summary.due.map((item) => (
              <li
                key={item.bookingId}
                className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <span className="grow">
                  <span className="block font-semibold">{item.title}</span>
                  <span className="block text-xs text-steel">
                    {f.dots(item.hours[0] && f.shortDay(item.hours[0]), f.hourRanges(item.hours))}
                  </span>
                </span>
                <span className="font-bold">{money(item.amountPiastres)}</span>
                <ButtonLink href={`/bookings/${item.bookingId}`} variant="soft">
                  {t('home.details')}
                  <span className="sr-only">: {item.title}</span>
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title={t('payments.monthly')}>
          <Bars
            max={highest}
            items={since.map(({ month, totalPiastres }) => ({
              key: month,
              label: f.shortMonth(month),
              value: f.pounds(totalPiastres),
              size: totalPiastres,
              text: t('payments.barOf', {
                month: f.monthYear(month),
                amount: f.pounds(totalPiastres),
              }),
            }))}
          />
        </Card>
        <Card title={t('payments.byKind')}>
          {total ? (
            <ul className="space-y-4">
              {purposes.map(({ purpose, totalPiastres }) => (
                <li key={purpose} className="text-sm">
                  <p className="mb-1 flex justify-between">
                    <span>{t(`payments.purpose.${purpose}`)}</span>
                    <span className="font-bold">{money(totalPiastres)}</span>
                  </p>
                  <div aria-hidden className="h-2 overflow-hidden rounded-full bg-border">
                    <div
                      className="h-full rounded-full bg-blue"
                      style={{ width: `${(totalPiastres / total) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-steel">{t('payments.empty')}</p>
          )}
        </Card>
      </div>

      <Card title={t('payments.recent')} className="mt-5">
        {page.items.length ? (
          <ul className="divide-y divide-border">
            {page.items.map((payment) => {
              const href = payment.bookingId
                ? `/bookings/${payment.bookingId}`
                : payment.tripBookingId
                  ? `/trips/booking/${payment.tripBookingId}`
                  : null;
              return (
                <li key={payment.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <IconTile icon={icons[payment.purpose]} />
                  <span className="min-w-40 grow">
                    {href ? (
                      <Link
                        href={href}
                        className="inline-block font-semibold underline-offset-4 hover:underline"
                      >
                        {payment.description}
                      </Link>
                    ) : (
                      <span className="font-semibold">{payment.description}</span>
                    )}
                    <span className="block text-xs text-steel">
                      {f.dots(f.date(payment.paidAt), t(`payments.purpose.${payment.purpose}`))}
                    </span>
                  </span>
                  <span className="ms-auto flex items-center gap-3">
                    <span className="font-bold">{money(payment.amountPiastres)}</span>
                    <Chip tone={payment.refundedPiastres ? 'grey' : 'lime'}>
                      {t(payment.refundedPiastres ? 'payments.refunded' : 'payments.paid')}
                    </Chip>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon="card" title={t('payments.empty')} text={t('payments.emptyText')} />
        )}
        {(cursor || page.next) && (
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            {cursor && (
              <ButtonLink href="/payments" variant="outline">
                {t('payments.newest')}
              </ButtonLink>
            )}
            {page.next && (
              <ButtonLink href={`/payments?after=${page.next}`} variant="outline">
                {t('payments.older')}
              </ButtonLink>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
