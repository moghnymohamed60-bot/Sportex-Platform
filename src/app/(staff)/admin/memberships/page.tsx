import { getTranslations } from 'next-intl/server';
import { Pager } from '@/components/admin/pager';
import { PlanButton } from '@/components/admin/plan-form';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, PageHead, Table, Tabs, type Tone } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import type { Actor } from '@/server/auth/actor';
import { requireRole } from '@/server/page';
import { documentTypes } from '@/shared';

export const generateMetadata = titled('staff.memberships.title');

const views = ['renewals', 'switches', 'plans'] as const;
const answers = ['PENDING', 'APPROVED', 'REJECTED'] as const;
type Answer = (typeof answers)[number];
const tones: Record<Answer, Tone> = { PENDING: 'lime', APPROVED: 'blue', REJECTED: 'red' };

export default async function MembershipsPage({ searchParams }: PageProps<'/admin/memberships'>) {
  const actor = await requireRole('ADMIN');
  const query = await searchParams;
  const tab = views.find((key) => key === one(query.tab)) ?? 'renewals';
  const [t, { waiting }] = await Promise.all([
    getTranslations('staff'),
    services().overview.overview(actor),
  ]);
  const counts = { renewals: waiting.RENEWAL, switches: waiting.SWITCH, plans: undefined };
  return (
    <>
      <PageHead
        trail={[{ label: t('admin.trail'), href: '/admin' }]}
        title={t('memberships.title')}
        subtitle={t('memberships.subtitle')}
      >
        {tab === 'plans' && <PlanButton />}
      </PageHead>
      <Tabs
        label={t('memberships.views')}
        current={tab}
        items={views.map((key) => ({
          key,
          label: t(`memberships.${key}`),
          href: `/admin/memberships?tab=${key}`,
          count: counts[key],
        }))}
      />
      {tab === 'renewals' && <Renewals actor={actor} />}
      {tab === 'switches' && (
        <Switches
          actor={actor}
          status={answers.find((key) => key === one(query.status)) ?? 'PENDING'}
          cursor={idOf(query.cursor)}
        />
      )}
      {tab === 'plans' && <Plans actor={actor} />}
    </>
  );
}

async function Renewals({ actor }: { actor: Actor }) {
  const [all, t, { items }] = await Promise.all([
    getTranslations(),
    getTranslations('staff.renewals'),
    services().overview.renewals(actor),
  ]);
  return (
    <Card title={t('title')} note={t('note')}>
      {items.length ? (
        <Table
          label={t('title')}
          head={[
            t('payer'),
            t('people'),
            t('amount'),
            t('requested'),
            <span key="act" className="sr-only">
              {t('received')}
            </span>,
          ]}
        >
          {items.map((row) => {
            const amount = all('common.money', { amount: f.pounds(row.amountPiastres) });
            return (
              <tr key={row.id}>
                <td>
                  <p className="font-bold">{row.paidBy}</p>
                  <p className="text-xs text-steel">{t('member', { number: row.memberNo })}</p>
                </td>
                <td>
                  {row.people.map(({ fullName, type, plan }) => (
                    <p key={fullName}>
                      {fullName}{' '}
                      <span className="text-xs text-steel">
                        {f.dots(all(`memberType.${type}`), plan)}
                      </span>
                    </p>
                  ))}
                </td>
                <td className="font-bold">{amount}</td>
                <td>{f.moment(row.requestedAt)}</td>
                <td className="text-end">
                  <ActionButton
                    said
                    path={`admin/renewals/${row.id}/received`}
                    done={t('done', { name: row.paidBy })}
                    aria-label={t('receivedFrom', { name: row.paidBy })}
                    confirm={{
                      title: t('confirmTitle'),
                      text: t('confirm', { name: row.paidBy, amount }),
                      yes: t('received'),
                      no: all('common.cancel'),
                    }}
                  >
                    {t('received')}
                  </ActionButton>
                </td>
              </tr>
            );
          })}
        </Table>
      ) : (
        <Empty icon="card" title={t('none')} text={t('noneText')} />
      )}
    </Card>
  );
}

async function Switches({
  actor,
  status,
  cursor,
}: {
  actor: Actor;
  status: Answer;
  cursor?: string;
}) {
  const [t, review, { items, next }] = await Promise.all([
    getTranslations('staff.switches'),
    getTranslations('staff.review'),
    services().switches.reviews(actor, { status, cursor, limit: 20 }),
  ]);
  const base = '/admin/memberships?tab=switches';
  return (
    <Card>
      <Tabs
        label={review('views')}
        current={status}
        items={answers.map((key) => ({ key, label: t(key), href: `${base}&status=${key}` }))}
      />
      {items.length ? (
        <Table
          label={t(status)}
          head={[
            t('member'),
            t('age'),
            t('submitted'),
            t('documents'),
            t('status'),
            <span key="open" className="sr-only">
              {t('view')}
            </span>,
          ]}
        >
          {items.map((row) => (
            <tr key={row.id}>
              <td>
                <p className="font-bold">{row.member.fullName}</p>
                <p className="text-xs text-steel">{f.dots(row.member.memberNo, row.reference)}</p>
              </td>
              <td>{row.member.age}</td>
              <td>{f.date(row.submittedAt)}</td>
              <td>{t('documentsOf', { count: row.documents, total: documentTypes.length })}</td>
              <td>
                <Chip tone={tones[status]}>{t(status)}</Chip>
              </td>
              <td className="text-end">
                <ButtonLink
                  href={`/admin/memberships/switches/${row.id}`}
                  variant="outline"
                  aria-label={t('reviewOf', { name: row.member.fullName })}
                >
                  {t(status === 'PENDING' ? 'review' : 'view')}
                </ButtonLink>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty icon="card" title={t(`no.${status}`)} />
      )}
      <Pager base={`${base}&status=${status}`} next={next} cursor={cursor} />
    </Card>
  );
}

async function Plans({ actor }: { actor: Actor }) {
  const [all, t, { items }] = await Promise.all([
    getTranslations(),
    getTranslations('staff.plans'),
    services().facilities.plans(actor),
  ]);
  return (
    <Card title={t('title')} note={t('note')}>
      {items.length ? (
        <Table
          label={t('title')}
          head={[
            t('name'),
            t('type'),
            t('length'),
            t('price'),
            t('status'),
            <span key="edit" className="sr-only">
              {all('common.edit')}
            </span>,
          ]}
        >
          {items.map((plan) => (
            <tr key={plan.id}>
              <td className="font-bold">{plan.name}</td>
              <td>{all(`memberType.${plan.memberType}`)}</td>
              <td>{t('months', { count: plan.months })}</td>
              <td>{all('common.money', { amount: f.pounds(plan.pricePiastres) })}</td>
              <td>
                <Chip tone={plan.isActive ? 'blue' : 'grey'}>
                  {t(plan.isActive ? 'onSale' : 'offSale')}
                </Chip>
              </td>
              <td className="text-end">
                <PlanButton plan={plan} />
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty icon="card" title={t('none')} />
      )}
    </Card>
  );
}
