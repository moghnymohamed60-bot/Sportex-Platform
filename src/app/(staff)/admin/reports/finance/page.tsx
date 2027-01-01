import { getTranslations } from 'next-intl/server';
import { PeriodBar } from '@/components/admin/period-bar';
import { FileLinks, ReportHead } from '@/components/admin/report-head';
import { Amount, Statement } from '@/components/admin/statement';
import { Bars } from '@/components/member/bars';
import { Card, Facts, Stat, Table } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { periodIn } from '@/server/report-pages';
import { growth } from '@/shared';

export const generateMetadata = titled('admin.finance.title');

export default async function FinancePage({ searchParams }: PageProps<'/admin/reports/finance'>) {
  const actor = await requireRole('ADMIN');
  const [all, t, page] = await Promise.all([
    getTranslations(),
    getTranslations('admin.finance'),
    services().finance.report(actor, periodIn(await searchParams)),
  ]);
  const { period, total, streams, held, methods, trend, open, courtBalance, compared, until } =
    page;
  const money = (piastres: number) => all('common.money', { amount: f.pounds(piastres) });
  const amount = (piastres: number) => <Amount piastres={piastres} />;
  const grown = growth(total.earned, total.previous);
  const query = new URLSearchParams({ by: period.by, at: period.at }).toString();
  const byRevenue = [...streams].sort((a, b) => b.total.earned - a.total.earned);
  const most = Math.max(1, ...streams.map((row) => row.total.earned));
  return (
    <>
      <ReportHead current="FINANCE">
        <FileLinks path="/admin/reports/finance" query={query} />
      </ReportHead>
      <PeriodBar
        path="/admin/reports/finance"
        period={period}
        today={page.today}
        note={
          page.running
            ? all('admin.reports.period.running', {
                name: f.periodName(period),
                until: f.date(until),
                before: f.days(compared.previous),
              })
            : all('admin.reports.period.compared', { before: f.days(compared.previous) })
        }
      />
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Stat
            icon="chart"
            tone="lime"
            label={t('kpi.earned')}
            value={money(total.earned)}
            hint={
              grown === null ? t('kpi.noPrevious') : t('kpi.previous', { change: f.change(grown) })
            }
          />
          <Stat
            icon="card"
            label={t('kpi.net')}
            value={money(total.gross - total.refunds)}
            hint={t('kpi.netHint', {
              gross: f.pounds(total.gross),
              refunds: f.pounds(total.refunds),
            })}
          />
          <Stat
            icon="clock"
            label={t('kpi.held')}
            value={money(held.closing)}
            hint={t('kpi.heldHint', { until: f.date(until) })}
          />
          <Stat
            icon="calendar"
            label={t('kpi.year')}
            value={money(total.year)}
            hint={t('kpi.yearHint', { until: f.date(until) })}
          />
          <Stat
            icon="refresh"
            label={t('kpi.refunds')}
            value={money(total.refunds)}
            hint={
              total.gross
                ? t('kpi.refundsHint', { share: f.percent(total.refunds / total.gross) })
                : undefined
            }
          />
          <Stat
            icon="users"
            label={t('kpi.average')}
            value={total.payments ? money(Math.round(total.gross / total.payments)) : '–'}
            hint={t('kpi.averageHint', { count: total.payments })}
          />
        </div>

        <Card title={t('trend.title')} note={t('trend.note')}>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t('trend.title')}>
            <div className="relative min-w-xl">
              <Bars
                max={Math.max(...trend.map(({ earned }) => earned), 0)}
                items={trend.map(({ month, earned }, index) => ({
                  key: month,
                  label: f.shortMonth(month),
                  value: (earned / 100_000).toLocaleString('en', { maximumFractionDigits: 1 }),
                  size: Math.max(earned, 0),
                  text: f.dots(
                    t('trend.bar', { month: f.monthYear(month), amount: f.pounds(earned) }),
                    page.running && index === trend.length - 1 && t('trend.soFar'),
                  ),
                }))}
              />
            </div>
          </div>
        </Card>

        <Statement page={page} />

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Card title={t('mix.title')}>
            {total.earned > 0 ? (
              <ul className="space-y-4 text-sm">
                {byRevenue.map(({ stream, total: own }) => (
                  <li key={stream}>
                    <p className="mb-1 flex justify-between gap-4">
                      <span>{t(`stream.${stream}`)}</span>
                      <span className="font-bold">
                        {f.dots(money(own.earned), f.percent(own.earned / total.earned))}
                      </span>
                    </p>
                    <div aria-hidden className="h-3">
                      <div
                        className="h-full min-w-0.5 rounded-e bg-blue"
                        style={{ width: `${(Math.max(own.earned, 0) / most) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-steel">{t('mix.none')}</p>
            )}
          </Card>
          <Card title={t('receipts.byMethod')} note={t('receipts.note')}>
            <Table
              label={t('receipts.byMethod')}
              head={[
                t('receipts.method'),
                ...(['payments', 'gross', 'refunds', 'net'] as const).map((key) => (
                  <span key={key} className="block text-end">
                    {t(`receipts.${key}`)}
                  </span>
                )),
              ]}
            >
              {methods.map((row) => (
                <tr key={row.method} className="[&_td+td]:text-end">
                  <td>{t(`method.${row.method}`)}</td>
                  <td>{row.payments}</td>
                  <td>{amount(row.gross)}</td>
                  <td>{amount(row.refunds)}</td>
                  <td>{amount(row.gross - row.refunds)}</td>
                </tr>
              ))}
              <tr className="font-bold [&_td+td]:text-end">
                <td>{t('receipts.total')}</td>
                <td>{total.payments}</td>
                <td>{amount(total.gross)}</td>
                <td>{amount(total.refunds)}</td>
                <td>{amount(total.gross - total.refunds)}</td>
              </tr>
            </Table>
          </Card>
        </div>

        <Card title={t('held.title')} note={t('held.note')}>
          <Table
            label={t('held.title')}
            head={[
              t('receipts.stream'),
              ...(['opening', 'received', 'earned', 'closing'] as const).map((key) => (
                <span key={key} className="block text-end">
                  {t(`held.${key}`)}
                </span>
              )),
            ]}
          >
            {[
              ...streams.map(({ stream, held: own }) => ({
                name: t(`stream.${stream}`),
                own,
                last: false,
              })),
              { name: t('held.total'), own: held, last: true },
            ].map(({ name, own, last }) => (
              <tr
                key={name}
                className={last ? 'font-bold [&_td+td]:text-end' : '[&_td+td]:text-end'}
              >
                <td>{name}</td>
                <td>{amount(own.opening)}</td>
                <td>{amount(own.received)}</td>
                <td>{amount(own.earned)}</td>
                <td>{amount(own.closing)}</td>
              </tr>
            ))}
          </Table>
        </Card>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Card title={t('open.title')} note={t('open.note')}>
            <Facts
              items={[
                [t('open.atClub'), f.dots(money(open.atClub.piastres), open.atClub.count)],
                [t('open.refunds'), f.dots(money(open.refunds.piastres), open.refunds.count)],
                [t('open.balance'), f.dots(money(courtBalance.piastres), courtBalance.count)],
              ]}
            />
            <p className="mt-3 text-xs text-steel">{t('open.balanceNote')}</p>
          </Card>
          <Card title={t('notes.title')}>
            <ul className="list-disc space-y-2 ps-5 text-sm text-steel">
              {(['accrual', 'when', 'cancelled', 'check', 'compare', 'limits'] as const).map(
                (key) => (
                  <li key={key}>{t(`notes.${key}`)}</li>
                ),
              )}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
