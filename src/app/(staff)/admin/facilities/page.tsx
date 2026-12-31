import { getTranslations } from 'next-intl/server';
import { CourtButton, MaintenanceForm } from '@/components/admin/facility-forms';
import { ReasonButton } from '@/components/admin/reason-button';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, PageHead, Table } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('staff.courts.title');

const clock = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** How many bookings show before the rest is asked for. */
const SHORT = 8;

export default async function FacilitiesPage({ searchParams }: PageProps<'/admin/facilities'>) {
  const actor = await requireRole('ADMIN');
  const long = one((await searchParams).bookings) === 'all';
  const { maintenance, facilities } = services();
  const [all, t, courts, repairs, page, { items }] = await Promise.all([
    getTranslations(),
    getTranslations('admin.bookings'),
    getTranslations('staff.courts'),
    getTranslations('admin.maintenance'),
    maintenance.page(actor),
    facilities.courts(actor),
  ]);
  // New ones first, so that none is missed.
  const sorted = [
    ...page.bookings.filter(({ reviewed }) => !reviewed),
    ...page.bookings.filter(({ reviewed }) => reviewed),
  ];
  const news = sorted.filter(({ reviewed }) => !reviewed).length;
  const bookings = long ? sorted : sorted.slice(0, Math.max(SHORT, news));
  return (
    <>
      <PageHead
        trail={[{ label: all('staff.admin.trail'), href: '/admin' }]}
        title={courts('title')}
        subtitle={courts('subtitle')}
      />
      <div className="space-y-5">
        <Card title={t('title')} note={t('note')}>
          {sorted.length ? (
            <Table
              label={t('title')}
              head={[
                t('court'),
                t('member'),
                t('when'),
                t('deposit'),
                <span key="act" className="sr-only">
                  {t('seen')}
                </span>,
              ]}
            >
              {bookings.map((row) => (
                <tr key={row.id}>
                  <td className="font-bold">{row.court}</td>
                  <td>
                    <p>{row.member}</p>
                    <p className="text-xs text-steel">{t('id', { number: row.memberNo })}</p>
                  </td>
                  <td>
                    <p>{f.shortDay(row.startsAt)}</p>
                    <p className="text-xs text-steel">{f.timeRange(row.startsAt, row.endsAt)}</p>
                  </td>
                  <td>
                    <Chip>{t('paid', { amount: f.pounds(row.depositPiastres) })}</Chip>
                    {row.restPiastres > 0 && (
                      <p className="mt-1 text-xs text-steel">
                        {t('rest', { amount: f.pounds(row.restPiastres) })}
                      </p>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      {row.reviewed ? (
                        <Chip tone="grey">{t('isSeen')}</Chip>
                      ) : (
                        <ActionButton
                          path={`admin/bookings/${row.id}/seen`}
                          done={t('seenDone')}
                          aria-label={t('seenOne', { name: row.member })}
                        >
                          {t('seen')}
                        </ActionButton>
                      )}
                      <ReasonButton
                        kind="booking"
                        path={`admin/bookings/${row.id}/cancel`}
                        label={t('cancel')}
                        title={t('cancelTitle', { name: row.member })}
                        text={t('cancelText')}
                        reason={t('reason')}
                        yes={t('cancelYes')}
                        done={t('cancelled')}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty icon="court" title={t('none')} />
          )}
          {bookings.length < sorted.length && (
            <ButtonLink href="/admin/facilities?bookings=all" variant="outline" className="mt-4">
              {t('all', { count: sorted.length })}
            </ButtonLink>
          )}
        </Card>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <MaintenanceForm places={page.places} today={page.today} />
          <Card title={repairs('list')}>
            {page.maintenance.length ? (
              <ul className="divide-y divide-border">
                {page.maintenance.map((row) => (
                  <li key={row.id} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0 grow">
                      <p className="font-bold">{row.place}</p>
                      <p className="text-sm">
                        {f.dots(f.shortDay(row.startsAt), f.timeRange(row.startsAt, row.endsAt))}
                      </p>
                      <p className="text-sm text-steel">{row.details}</p>
                    </div>
                    <ActionButton
                      method="DELETE"
                      path={`admin/maintenance/${row.id}`}
                      variant="danger-outline"
                      done={repairs('cancelled')}
                      aria-label={repairs('cancelOne', { name: row.place })}
                      confirm={{
                        title: repairs('cancelTitle'),
                        text: repairs('cancelText'),
                        yes: repairs('cancel'),
                        no: all('common.cancel'),
                      }}
                    >
                      {repairs('cancel')}
                    </ActionButton>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="settings" title={repairs('none')} />
            )}
          </Card>
        </div>
        <Card title={courts('list')} aside={<CourtButton />}>
          {items.length ? (
            <Table
              label={courts('list')}
              head={[
                courts('court'),
                courts('hours'),
                courts('price'),
                courts('upcoming'),
                courts('status'),
                <span key="edit" className="sr-only">
                  {all('common.edit')}
                </span>,
              ]}
            >
              {items.map((court) => (
                <tr key={court.id}>
                  <td>
                    <p className="font-bold">{court.name}</p>
                    <p className="text-xs text-steel">
                      {courts('about', {
                        sport: court.sport,
                        surface: court.surface,
                        players: court.players,
                      })}
                    </p>
                  </td>
                  <td>
                    {courts('open', {
                      from: f.hour(clock(court.opensHour)),
                      to: f.hour(clock(court.closesHour)),
                    })}
                  </td>
                  <td>
                    <p>{all('common.money', { amount: f.pounds(court.pricePiastres) })}</p>
                    <p className="text-xs text-steel">
                      {courts('deposit', {
                        amount: all('common.money', { amount: f.pounds(court.depositPiastres) }),
                      })}
                    </p>
                  </td>
                  <td>{court.upcoming}</td>
                  <td>
                    <Chip tone={court.isActive ? 'blue' : 'grey'}>
                      {courts(court.isActive ? 'active' : 'hidden')}
                    </Chip>
                  </td>
                  <td className="text-end">
                    <CourtButton court={court} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty icon="court" title={courts('none')} />
          )}
        </Card>
      </div>
    </>
  );
}
