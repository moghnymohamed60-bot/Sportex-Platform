import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ReportBuilder } from '@/components/admin/report-builder';
import { Button } from '@/components/ui/button';
import { Select, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import { operationsQuerySchema } from '@/shared';

export const generateMetadata = titled('admin.reports.title');

export default async function AdminReportsPage({ searchParams }: PageProps<'/admin/reports'>) {
  const actor = await requireRole('ADMIN');
  const query = await searchParams;
  const day = (value: string | string[] | undefined) =>
    operationsQuerySchema.shape.from.safeParse(one(value)).data;
  const sport = idOf(query.sport);
  const [all, t, page] = await Promise.all([
    getTranslations(),
    getTranslations('admin.reports'),
    orNotFound(
      services().reports.operations(actor, { from: day(query.from), to: day(query.to), sport }),
    ),
  ]);
  const { from, to, today } = page;
  const period = (start: string, end: string) => `${f.date(start)} – ${f.date(end)}`;
  return (
    <>
      <PageHead
        trail={[{ label: all('staff.admin.trail'), href: '/admin' }]}
        title={t('title')}
        subtitle={t('subtitle')}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_2fr]">
        <Card title={t('build')}>
          <form key={`${from}${to}${sport}`} action="/admin/reports" className="space-y-5">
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
            <Button type="submit" variant="outline" size="lg" className="w-full">
              {t('show')}
            </Button>
          </form>
        </Card>
        <div className="min-w-0 space-y-5">
          <ReportBuilder
            figures={page.preview}
            period={f.dots(period(from, to), page.preview.sport ?? t('all'))}
            from={from}
            to={to}
            sport={sport}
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
                            period(report.startsOn, report.endsOn),
                            report.scope ??
                              t(report.kind === 'INJURY_SUMMARY' ? 'allTeams' : 'all'),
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
      </div>
    </>
  );
}
