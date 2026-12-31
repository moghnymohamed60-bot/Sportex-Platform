import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { VisitChip } from '@/components/visitors/status';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, IconTile, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('invite.yours');

export default async function VisitorsPage() {
  const actor = await requireRole('MEMBER');
  const [t, { items }] = await Promise.all([getTranslations(), services().visitors.list(actor)]);
  return (
    <>
      <PageHead
        trail={[{ label: t('services.title'), href: '/services' }]}
        title={t('invite.yours')}
        subtitle={t('invite.ahead')}
      >
        <ButtonLink href="/visitors/new">{t('invite.title')}</ButtonLink>
      </PageHead>
      {items.length ? (
        <ul className="space-y-3">
          {items.map((visit) => (
            <li key={visit.id}>
              <Link
                href={`/visitors/${visit.id}`}
                className="flex flex-wrap items-center gap-4 rounded-card border border-border bg-white p-4 shadow-card hover:border-blue"
              >
                <IconTile icon="qr" />
                <span className="min-w-0 grow basis-40">
                  <span className="block font-bold">{visit.name}</span>
                  <span className="block text-sm text-steel">
                    {f.dots(f.longDay(visit.visitDate), visit.reference)}
                  </span>
                </span>
                <VisitChip status={visit.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <Empty icon="qr" title={t('invite.empty')} text={t('invite.emptyText')}>
            <ButtonLink href="/visitors/new">{t('invite.title')}</ButtonLink>
          </Empty>
        </Card>
      )}
    </>
  );
}
