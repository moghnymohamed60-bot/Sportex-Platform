import { getTranslations } from 'next-intl/server';
import { ItemButton, OrderButton } from '@/components/admin/equipment-forms';
import { ReasonButton } from '@/components/admin/reason-button';
import { ActionButton } from '@/components/ui/action';
import { Card, Chip, Empty, PageHead, Table, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { EquipmentStatus } from '@/shared';

export const generateMetadata = titled('admin.equipment.title');

const tones: Record<EquipmentStatus, Tone> = {
  WAITING: 'lime',
  CONFIRMED: 'blue',
  ORDERED: 'amber',
  REJECTED: 'red',
  CANCELLED: 'grey',
};

export default async function AdminEquipmentPage() {
  const actor = await requireRole('ADMIN');
  const [all, t, { items, requests }] = await Promise.all([
    getTranslations(),
    getTranslations('admin.equipment'),
    services().equipment.forAdmin(actor),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: all('staff.admin.trail'), href: '/admin' }]}
        title={t('title')}
        subtitle={t('subtitle')}
      />
      <div className="space-y-5">
        <Card title={t('requests')}>
          {requests.length ? (
            <Table
              label={t('requests')}
              head={[t('item'), t('coach'), t('needed'), t('stock'), t('action')]}
            >
              {requests.map((row) => {
                const short = row.quantity - row.available;
                return (
                  <tr key={row.id}>
                    <td>
                      <p className="font-bold">
                        {t('quantity', { item: row.item, count: row.quantity })}
                      </p>
                      {row.note && <p className="max-w-64 text-xs text-steel">{row.note}</p>}
                    </td>
                    <td>
                      <p>{row.coach}</p>
                      <p className="text-xs text-steel">{row.team}</p>
                    </td>
                    <td>
                      <p>{f.shortDay(row.neededOn)}</p>
                      {row.priority === 'URGENT' && <Chip tone="red">{t('urgent')}</Chip>}
                    </td>
                    <td>
                      <span className="me-2 font-bold">{row.available}</span>
                      {row.status === 'WAITING' && (
                        <Chip tone={short > 0 ? 'amber' : 'blue'}>
                          {short > 0 ? t('short', { count: short }) : t('enough')}
                        </Chip>
                      )}
                    </td>
                    <td>
                      {row.status === 'WAITING' ? (
                        <div className="flex gap-2">
                          {short > 0 ? (
                            <OrderButton id={row.id} item={row.item} short={short} />
                          ) : (
                            <ActionButton
                              said
                              path={`admin/equipment/requests/${row.id}/confirm`}
                              done={t('confirmed')}
                            >
                              {t('confirm')}
                            </ActionButton>
                          )}
                          <ReasonButton
                            kind="equipment"
                            path={`admin/equipment/requests/${row.id}/reject`}
                            label={t('reject')}
                            title={t('rejectTitle', { item: row.item })}
                            reason={t('reason')}
                            yes={t('reject')}
                            done={t('rejected')}
                          />
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3">
                          <Chip tone={tones[row.status]}>
                            {all(`coach.equipment.status.${row.status}`)}
                          </Chip>
                          {row.order && (
                            <span className="text-xs text-steel">
                              {t('orderedOf', {
                                reference: row.order.reference,
                                count: row.order.quantity,
                              })}
                            </span>
                          )}
                          {row.status === 'ORDERED' && (
                            <ActionButton
                              said
                              variant="outline"
                              path={`admin/equipment/requests/${row.id}/receive`}
                              done={t('receiveDone')}
                              confirm={{
                                title: t('receiveTitle'),
                                text: t('receiveText'),
                                yes: t('receive'),
                                no: all('common.cancel'),
                              }}
                            >
                              {t('receive')}
                            </ActionButton>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <Empty icon="ball" title={t('none')} />
          )}
        </Card>
        <Card title={t('inventory')} aside={<ItemButton />}>
          {items.length ? (
            <Table
              label={t('inventory')}
              head={[
                t('item'),
                t('total'),
                t('inUse'),
                t('available'),
                t('state'),
                <span key="edit" className="sr-only">
                  {all('common.edit')}
                </span>,
              ]}
            >
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="font-bold">{item.name}</td>
                  <td>{item.total}</td>
                  <td>{item.inUse}</td>
                  <td>{item.available}</td>
                  <td>
                    <Chip tone={item.low ? 'red' : 'blue'}>{t(item.low ? 'low' : 'good')}</Chip>
                  </td>
                  <td className="text-end">
                    <ItemButton item={item} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty icon="ball" title={t('empty')} />
          )}
        </Card>
      </div>
    </>
  );
}
