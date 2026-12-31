import { getTranslations } from 'next-intl/server';
import { Entries } from '@/components/admin/entries';
import { Pager } from '@/components/admin/pager';
import { Review } from '@/components/admin/review';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty, PageHead, Table, Tabs } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('staff.visitors.title');

const answers = ['PENDING', 'APPROVED', 'REJECTED'] as const;

export default async function AdminVisitorsPage({ searchParams }: PageProps<'/admin/visitors'>) {
  const actor = await requireRole('ADMIN');
  const query = await searchParams;
  const status = answers.find((key) => key === one(query.tab)) ?? 'PENDING';
  const cursor = idOf(query.cursor);
  const { visitors } = services();
  const [t, { items, next }, entries] = await Promise.all([
    getTranslations('staff'),
    visitors.reviews(actor, { status, cursor, limit: 20 }),
    visitors.entries(actor),
  ]);
  return (
    <>
      <PageHead
        trail={[{ label: t('admin.trail'), href: '/admin' }]}
        title={t('visitors.title')}
        subtitle={t('visitors.subtitle')}
      >
        <ButtonLink href="/admin/visitors/scan" size="lg">
          <Icon name="qr" />
          {t('visitors.scan')}
        </ButtonLink>
      </PageHead>
      <Tabs
        label={t('review.views')}
        current={status}
        items={answers.map((key) => ({
          key,
          label: t(`visitors.${key}`),
          href: `/admin/visitors?tab=${key}`,
        }))}
      />
      <div className="space-y-5">
        <Card>
          {items.length ? (
            <Table
              label={t(`visitors.${status}`)}
              head={[
                t('visitors.visitor'),
                t('visitors.invitedBy'),
                t('visitors.visitDate'),
                t(status === 'PENDING' ? 'review.answer' : 'review.reason'),
              ]}
            >
              {items.map((visit) => (
                <tr key={visit.id}>
                  <td>
                    <p className="font-bold">{visit.name}</p>
                    <p className="text-xs text-steel">
                      {t('visitors.born', {
                        reference: visit.reference,
                        day: f.date(visit.birthDate),
                      })}
                    </p>
                  </td>
                  <td>
                    <p>{visit.invitedBy.fullName}</p>
                    <p className="text-xs text-steel">
                      {visit.invitedBy.memberUntil
                        ? t('visitors.memberUntil', {
                            number: visit.invitedBy.memberNo,
                            day: f.date(visit.invitedBy.memberUntil),
                          })
                        : t('visitors.notActive', { number: visit.invitedBy.memberNo })}
                    </p>
                  </td>
                  <td>
                    <Chip>{f.shortDay(visit.visitDate)}</Chip>
                  </td>
                  <td>
                    {status === 'PENDING' ? (
                      <Review
                        path={`admin/visitors/${visit.id}/review`}
                        name={visit.name}
                        approved={t('visitors.approved')}
                        refused={t('visitors.refused')}
                      />
                    ) : (
                      (visit.reviewNote ?? '–')
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty icon="qr" title={t(`visitors.no.${status}`)} />
          )}
          <Pager base={`/admin/visitors?tab=${status}`} next={next} cursor={cursor} />
        </Card>
        <Entries items={entries.items} />
      </div>
    </>
  );
}
