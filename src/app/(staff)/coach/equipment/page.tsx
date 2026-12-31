import { getTranslations } from 'next-intl/server';
import { EquipmentForm } from '@/components/coach/equipment-form';
import { ActionButton } from '@/components/ui/action';
import { Card, Chip, Empty, PageHead, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { EquipmentStatus } from '@/shared';

export const generateMetadata = titled('coach.equipment.title');

const tones: Record<EquipmentStatus, Tone> = {
  WAITING: 'lime',
  CONFIRMED: 'blue',
  ORDERED: 'amber',
  REJECTED: 'red',
  CANCELLED: 'grey',
};

export default async function CoachEquipmentPage() {
  const actor = await requireRole('COACH');
  const [t, { items, requests, today }] = await Promise.all([
    getTranslations(),
    services().equipment.forCoach(actor),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: t('coach.role'), href: '/coach' }]}
        here={t('coach.nav.equipment')}
        title={t('coach.equipment.title')}
        subtitle={t('coach.equipment.subtitle')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_1fr]">
        <EquipmentForm items={items} today={today} />
        <Card title={t('coach.equipment.mine')} note={t('coach.equipment.mineNote')}>
          {requests.length ? (
            <ul className="divide-y divide-border">
              {requests.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center gap-3 py-4 last:pb-0">
                  <div className="min-w-40 grow">
                    <p className="font-bold">{request.item}</p>
                    <p className="text-xs text-steel">
                      {f.dots(
                        t('coach.equipment.line', {
                          quantity: request.quantity,
                          date: f.shortDay(request.neededOn),
                        }),
                        request.priority === 'URGENT' && t('coach.equipment.URGENT'),
                      )}
                    </p>
                    {(request.reviewNote ?? request.note) && (
                      <p className="text-xs text-steel">{request.reviewNote ?? request.note}</p>
                    )}
                  </div>
                  <Chip tone={tones[request.status]}>
                    {t(`coach.equipment.status.${request.status}`)}
                  </Chip>
                  {request.status === 'WAITING' && (
                    <ActionButton
                      path={`coach/equipment/requests/${request.id}/cancel`}
                      variant="quiet"
                      className="px-2"
                      done={t('coach.equipment.taken')}
                      aria-label={t('coach.equipment.cancelOne', { item: request.item })}
                    >
                      {t('coach.equipment.cancel')}
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              icon="ball"
              title={t('coach.equipment.none')}
              text={t('coach.equipment.noneText')}
            />
          )}
        </Card>
      </div>
    </>
  );
}
