import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/ui/button';
import {
  Card,
  Chip,
  Empty,
  PageHead,
  Stat,
  Table,
  TimeTile,
  type Tone,
} from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { RequestKind } from '@/shared';

export const generateMetadata = titled('admin.nav.overview');

const tones: Record<RequestKind, Tone> = {
  REGISTRATION: 'blue',
  VISITOR: 'lime',
  SWITCH: 'navy',
  RENEWAL: 'navy',
  EQUIPMENT: 'amber',
  BOOKING: 'blue',
  REPORT: 'red',
  PLAN: 'lime',
};

export default async function AdminHomePage() {
  const actor = await requireRole('ADMIN');
  const [t, page] = await Promise.all([getTranslations(), services().overview.overview(actor)]);
  const { waiting } = page;
  const hint = (count: number) => t(count ? 'admin.home.waiting' : 'admin.home.none');
  return (
    <>
      <PageHead
        trail={[{ label: t('staff.admin.trail'), href: '/admin' }]}
        here={t('admin.nav.overview')}
        title={t('admin.home.welcome', { name: f.firstName(page.admin.fullName) })}
        subtitle={t('staff.admin.subtitle', { day: f.longDay(page.now) })}
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon="users"
          label={t('admin.home.active')}
          value={page.activeMembers.toLocaleString('en')}
          hint={t('admin.home.valid')}
          href="/admin/memberships"
        />
        <Stat
          icon="qr"
          tone="lime"
          label={t('admin.home.visitors')}
          value={waiting.VISITOR}
          hint={hint(waiting.VISITOR)}
          href="/admin/visitors"
        />
        <Stat
          icon="court"
          label={t('admin.home.bookings')}
          value={waiting.BOOKING}
          hint={hint(waiting.BOOKING)}
          href="/admin/facilities"
        />
        <Stat
          icon="ball"
          tone="lime"
          label={t('admin.home.equipment')}
          value={waiting.EQUIPMENT}
          hint={hint(waiting.EQUIPMENT)}
          href="/admin/equipment"
        />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.8fr_1fr]">
        <Card title={t('staff.admin.requests')} note={t('staff.admin.requestsNote')}>
          {page.requests.length ? (
            <Table
              label={t('staff.admin.requests')}
              head={[
                t('staff.admin.request'),
                t('staff.admin.from'),
                t('staff.admin.type'),
                <span key="open" className="sr-only">
                  {t('staff.admin.review')}
                </span>,
              ]}
            >
              {page.requests.map(({ id, kind, title, from, at, link }) => (
                <tr key={`${kind}${id}`}>
                  <td className="max-w-72">
                    <p className="font-bold">{title}</p>
                    <p className="text-xs text-steel">{f.moment(at)}</p>
                  </td>
                  <td>{from}</td>
                  <td>
                    <Chip tone={tones[kind]}>{t(`staff.kinds.${kind}`)}</Chip>
                  </td>
                  <td className="text-end">
                    <ButtonLink
                      href={link}
                      variant="outline"
                      aria-label={t('staff.admin.reviewOne', { title })}
                    >
                      {t('staff.admin.review')}
                    </ButtonLink>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty
              icon="check"
              title={t('staff.admin.nothing')}
              text={t('staff.admin.nothingText')}
            />
          )}
        </Card>
        <Card title={t('staff.admin.today')} note={f.fullDay(page.now)}>
          {page.today.length ? (
            <ul className="space-y-4">
              {page.today.map(({ id, at, title, place }) => (
                <li key={id} className="flex items-center gap-4">
                  <TimeTile at={at} tone={at < page.now ? 'navy' : 'blue'} />
                  <div className="min-w-0">
                    <p className="font-bold">{title}</p>
                    {place && <p className="text-sm text-steel">{place}</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="calendar" title={t('staff.admin.noToday')} />
          )}
        </Card>
      </div>
    </>
  );
}
