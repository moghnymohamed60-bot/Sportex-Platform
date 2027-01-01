import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { personOf } from '@/lib/page';
import { services } from '@/server/app';
import { download, isFileKind } from '@/server/files/download';
import { financeFile } from '@/server/files/finance-file';
import { requireRole } from '@/server/page';
import { periodIn } from '@/server/report-pages';

/** The finance report as an Excel or a PDF file. */
export async function GET(
  request: Request,
  { params }: RouteContext<'/admin/reports/finance/[file]'>,
) {
  const actor = await requireRole('ADMIN');
  const { file } = await params;
  if (!isFileKind(file)) notFound();
  const query = periodIn(Object.fromEntries(new URL(request.url).searchParams));
  const { finance, clock } = services();
  const [t, report, ledger, person] = await Promise.all([
    getTranslations(),
    finance.report(actor, query),
    finance.ledger(actor, query),
    personOf(actor.userId),
  ]);
  const made = { at: clock.now().toISOString(), by: person.fullName };
  return download(
    financeFile(t, report, ledger, made),
    file,
    `finance-${report.period.at}`,
    t('admin.reports.file.summary'),
  );
}
