import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { playerLine, ReportFacts, StageChip, useInjuryName } from '@/components/doctor/parts';
import { StartCase } from '@/components/doctor/start-case';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import type { CaseItem } from '@/shared';

export const generateMetadata = titled('staff.inbox.title');

export default async function InboxPage({ searchParams }: PageProps<'/doctor/inbox'>) {
  const actor = await requireRole('DOCTOR');
  const wanted = idOf((await searchParams).report);
  const [t, { queue }] = await Promise.all([getTranslations(), services().doctor.desk(actor)]);
  const items = queue
    .filter(({ reportId }) => reportId)
    .toSorted((a, b) => Number(!!a.caseId) - Number(!!b.caseId) || b.at.localeCompare(a.at));
  const id = wanted ?? items[0]?.reportId;
  const report = id ? await orNotFound(services().doctor.report(actor, id)) : null;
  return (
    <>
      <PageHead
        trail={[{ label: t('staff.desk.trail'), href: '/doctor' }]}
        title={t('staff.inbox.title')}
        subtitle={t('doctor.inbox.subtitle')}
      />
      {!report ? (
        <Card>
          <Empty
            icon="check"
            title={t('staff.report.noneWaiting')}
            text={t('staff.desk.nothingText')}
          >
            <ButtonLink href="/doctor/cases" variant="outline">
              {t('doctor.inbox.cases')}
            </ButtonLink>
          </Empty>
        </Card>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
          <Card title={t('doctor.inbox.list')} className="max-lg:order-last">
            {items.length ? (
              <ul className="space-y-3">
                {items.map((item) => (
                  <InboxItem
                    key={item.reportId}
                    item={item}
                    current={item.reportId === report.id}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-steel">{t('staff.report.noneWaiting')}</p>
            )}
          </Card>
          <Card
            title={t('staff.report.from', { coach: report.coach })}
            note={t('staff.report.sent', { at: f.moment(report.sentAt) })}
          >
            <p className="mb-3 border-b border-border pb-3">
              <span className="block text-lg font-bold">{report.player.name}</span>
              <span className="text-sm text-steel">{playerLine(report.player)}</span>
            </p>
            <ReportFacts report={report} />
            <div className="mt-6">
              {report.caseId ? (
                <ButtonLink href={`/doctor/cases/${report.caseId}`} size="lg">
                  {t('staff.report.openCase')}
                </ButtonLink>
              ) : (
                <StartCase reportId={report.id} />
              )}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}

function InboxItem({ item, current }: { item: CaseItem; current: boolean }) {
  const injuryName = useInjuryName();
  return (
    <li>
      <Link
        href={`/doctor/inbox?report=${item.reportId}`}
        aria-current={current ? 'true' : undefined}
        className={cx(
          'flex items-center justify-between gap-3 rounded-xl border p-4',
          current ? 'border-lime bg-lime-tint' : 'border-border bg-white hover:border-blue',
        )}
      >
        <span className="min-w-0">
          <span className="block font-bold">{item.player.name}</span>
          <span className="block text-xs text-slate">
            {f.dots(item.injury && injuryName(item.injury), f.dayMonth(item.at))}
          </span>
        </span>
        <StageChip stage={item.stage} />
      </Link>
    </li>
  );
}
