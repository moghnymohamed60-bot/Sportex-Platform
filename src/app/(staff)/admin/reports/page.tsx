import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { PeriodBar } from '@/components/admin/period-bar';
import { ReportBuilder } from '@/components/admin/report-builder';
import { ReportHead } from '@/components/admin/report-head';
import { Button } from '@/components/ui/button';
import { Select, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { requireRole } from '@/server/page';
import { activityFor } from '@/server/report-pages';
import { isOtherDays, periodFrom } from '@/shared';

export const generateMetadata = titled('admin.reports.title');

export default async function AdminReportsPage({ searchParams }: PageProps<'/admin/reports'>) {
  const actor = await requireRole('ADMIN');
  const { query, page } = await activityFor(actor, await searchParams);
  const t = await getTranslations('admin.reports');
  const { from, to, today, before } = page;
  const { sport } = query;
  const period = isOtherDays(query) ? null : periodFrom(query, today);
  const chosen = new URLSearchParams({
    ...(period ? { by: period.by, at: period.at } : { from, to }),
    ...(sport && { sport }),
  }).toString();
  return (
    <>
      <ReportHead current="ACTIVITY" />
      <PeriodBar
        path="/admin/reports"
        period={period}
        today={today}
        keep={sport ? { sport } : undefined}
        note={
          period && to < period.to
            ? t('period.running', {
                name: f.periodName(period),
                until: f.date(to),
                before: f.days(before),
              })
            : t('period.compared', { before: f.days(before) })
        }
      >
        <details className="mt-2" open={!period || Boolean(sport)}>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-bold text-ink">
            {t('period.other')}
          </summary>
          <form
            key={chosen}
            action="/admin/reports"
            className="grid items-start gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-4"
          >
            <TextField type="date" name="from" label={t('from')} defaultValue={from} max={today} />
            <TextField type="date" name="to" label={t('to')} defaultValue={to} max={today} />
            <Select
              name="sport"
              label={t('sport')}
              hint={t('sportNote')}
              defaultValue={sport ?? ''}
            >
              <option value="">{t('all')}</option>
              {page.sports.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline" size="lg" className="lg:mt-7">
              {t('show')}
            </Button>
          </form>
        </details>
      </PeriodBar>
      <div className="min-w-0 space-y-5">
        <ReportBuilder
          figures={page.preview}
          before={before}
          period={f.dots(
            period && f.periodName(period),
            f.days({ from, to }),
            page.preview.sport ?? t('all'),
          )}
          from={from}
          to={to}
          sport={sport}
          query={chosen}
        />
        <Card title={t('list')}>
          {page.reports.length ? (
            <ul className="divide-y divide-border">
              {page.reports.map((report) => (
                <li key={report.id}>
                  <Link
                    href={`/admin/reports/${report.id}`}
                    className="flex min-h-16 items-center gap-3 py-3 hover:text-ink"
                  >
                    <span className="min-w-0 grow">
                      <span className="flex flex-wrap items-center gap-2 font-bold">
                        {t(`kind.${report.kind}`)}
                        {report.kind === 'INJURY_SUMMARY' && !report.opened && (
                          <Chip tone="lime">{t('new')}</Chip>
                        )}
                      </span>
                      <span className="block text-sm">
                        {f.dots(
                          f.days({ from: report.startsOn, to: report.endsOn }),
                          report.scope ?? t(report.kind === 'INJURY_SUMMARY' ? 'allTeams' : 'all'),
                        )}
                      </span>
                      <span className="block text-xs text-steel">
                        {t('by', { at: f.moment(report.sentAt), name: report.by })}
                      </span>
                    </span>
                    <Icon name="chevron" className="size-5 text-steel" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="chart" title={t('none')} />
          )}
        </Card>
      </div>
    </>
  );
}
