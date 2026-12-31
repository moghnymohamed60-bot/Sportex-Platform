import { getTranslations } from 'next-intl/server';
import { OperationsView } from '@/components/admin/operations';
import { SummaryTable } from '@/components/staff/summary-table';
import { Card, PageHead } from '@/components/ui/parts';
import { PrintButton } from '@/components/ui/print-button';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('admin.reports.report');

export default async function AdminReportPage({ params }: PageProps<'/admin/reports/[id]'>) {
  const actor = await requireRole('ADMIN');
  const { id } = await params;
  const [all, t, report] = await Promise.all([
    getTranslations(),
    getTranslations('admin.reports'),
    orNotFound(services().reports.report(actor, id)),
  ]);
  const injuries = report.kind === 'INJURY_SUMMARY';
  return (
    <>
      <PageHead
        trail={[
          { label: all('staff.admin.trail'), href: '/admin' },
          { label: t('title'), href: '/admin/reports' },
        ]}
        title={t(`kind.${report.kind}`)}
        subtitle={f.dots(
          `${f.date(report.startsOn)} – ${f.date(report.endsOn)}`,
          report.scope ?? t(injuries ? 'allTeams' : 'all'),
        )}
      >
        <PrintButton variant="outline" className="print:hidden">
          {all('common.print')}
        </PrintButton>
      </PageHead>
      <Card
        title={t(injuries ? 'injuriesNote' : 'report')}
        note={t('by', { at: f.moment(report.sentAt), name: report.by })}
      >
        {report.operations && <OperationsView figures={report.operations} />}
        {report.injuries && (
          <SummaryTable label={t('kind.INJURY_SUMMARY')} rows={report.injuries.rows} />
        )}
      </Card>
    </>
  );
}
