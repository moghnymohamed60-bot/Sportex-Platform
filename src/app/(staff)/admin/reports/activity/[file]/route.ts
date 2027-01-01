import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import * as f from '@/lib/format';
import { personOf } from '@/lib/page';
import { services } from '@/server/app';
import { activityFile } from '@/server/files/activity-file';
import { download, isFileKind } from '@/server/files/download';
import { requireRole } from '@/server/page';
import { activityFor } from '@/server/report-pages';
import { isOtherDays, onlyParts, periodFrom, reportParts } from '@/shared';

/** The club activity report as an Excel or a PDF file, with the parts that were ticked. */
export async function GET(
  request: Request,
  { params }: RouteContext<'/admin/reports/activity/[file]'>,
) {
  const actor = await requireRole('ADMIN');
  const { file } = await params;
  if (!isFileKind(file)) notFound();
  const search = Object.fromEntries(new URL(request.url).searchParams);
  const wanted = search.parts?.split(',');
  const parts = reportParts.filter((part) => !wanted || wanted.includes(part));
  const [t, { query, page }, person] = await Promise.all([
    getTranslations(),
    activityFor(actor, search),
    personOf(actor.userId),
  ]);
  const { from, to } = page;
  const period = isOtherDays(query) ? null : periodFrom(query, page.today);
  return download(
    activityFile(t, {
      club: person.club.name,
      period: f.dots(period && f.periodName(period), f.days({ from, to })),
      figures: onlyParts(page.preview, parts),
      before: onlyParts(page.before, parts),
      made: { at: services().clock.now().toISOString(), by: person.fullName },
    }),
    file,
    `club-activity-${period?.at ?? `${from}-${to}`}`,
    t('admin.reports.file.summary'),
  );
}
