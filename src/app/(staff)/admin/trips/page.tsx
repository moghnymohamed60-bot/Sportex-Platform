import { getTranslations } from 'next-intl/server';
import { TripButton } from '@/components/admin/trip-form';
import { Photo } from '@/components/photo';
import { ActionButton } from '@/components/ui/action';
import { Card, Chip, Empty, PageHead, Table, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { AdminTrip } from '@/shared';

export const generateMetadata = titled('staff.trips.title');

const tones: Record<AdminTrip['status'], Tone> = {
  DRAFT: 'amber',
  OPEN: 'blue',
  CANCELLED: 'red',
  COMPLETED: 'grey',
};

export default async function AdminTripsPage() {
  const actor = await requireRole('ADMIN');
  const [all, t, { now, items }] = await Promise.all([
    getTranslations(),
    getTranslations('staff.trips'),
    services().facilities.tripList(actor),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: all('staff.admin.trail'), href: '/admin' }]}
        title={t('title')}
        subtitle={t('subtitle')}
      >
        <TripButton />
      </PageHead>
      <Card title={t('list')}>
        {items.length ? (
          <Table
            label={t('list')}
            head={[
              t('trip'),
              t('when'),
              t('price'),
              t('seats'),
              t('status'),
              <span key="edit" className="sr-only">
                {all('common.edit')}
              </span>,
            ]}
          >
            {items.map((trip) => {
              const coming = trip.startsAt > now && ['DRAFT', 'OPEN'].includes(trip.status);
              return (
                <tr key={trip.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Photo
                        decorative
                        id={trip.imageId}
                        sizes="64px"
                        className="size-14 shrink-0 rounded-xl"
                      />
                      <div>
                        <p className="font-bold">{trip.title}</p>
                        <p className="text-xs text-steel">{trip.city}</p>
                      </div>
                    </div>
                  </td>
                  <td>{f.moment(trip.startsAt)}</td>
                  <td>{all('common.money', { amount: f.pounds(trip.pricePiastres) })}</td>
                  <td>{t('taken', { taken: trip.taken, capacity: trip.capacity })}</td>
                  <td>
                    <Chip tone={tones[trip.status]}>{all(`staff.tripStatus.${trip.status}`)}</Chip>
                  </td>
                  <td>
                    {coming && (
                      <div className="flex justify-end gap-2">
                        <TripButton trip={trip} />
                        <ActionButton
                          said
                          variant="danger-outline"
                          path={`admin/trips/${trip.id}/cancel`}
                          done={t('cancelled')}
                          aria-label={t('cancelOne', { name: trip.title })}
                          confirm={{
                            title: t('cancelTitle', { name: trip.title }),
                            text: trip.taken
                              ? t('cancelText', { count: trip.taken })
                              : t('cancelEmpty'),
                            yes: t('cancelTrip'),
                            no: t('keep'),
                          }}
                        >
                          {t('cancel')}
                        </ActionButton>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <Empty icon="bus" title={t('none')} />
        )}
      </Card>
    </>
  );
}
