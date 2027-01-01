import type { useTranslations } from 'next-intl';
import * as f from '@/lib/format';
import { earningLines, growth, type Finance, type LedgerRow, type MoneyFigures } from '@/shared';
import type { ReportFile, ReportRow, ReportTable } from './report-file';

type Translate = ReturnType<typeof useTranslations<never>>;
export interface Made {
  at: string;
  by: string;
}
const pounds = (piastres: number) => piastres / 100;

/** A row under the others that adds all of them up. */
export const totalRow = (rows: ReportRow[], cells: ReportRow['cells']): ReportRow => ({
  cells,
  look: 'total',
  adds: rows.map((_, index) => index),
});

/** The finance report as tables. The ledger is for the Excel file only. */
export function financeFile(
  t: Translate,
  report: Finance,
  ledger: LedgerRow[],
  made: Made,
): ReportFile {
  const { period, until, compared, streams, total, held, methods, trend, open } = report;
  const text = (key: string, values?: Record<string, string | number>) =>
    t(`admin.finance.${key}`, values);
  const money = (piastres: number) => t('common.money', { amount: f.pounds(piastres) });
  const grown = growth(total.earned, total.previous);
  const share = (figures: MoneyFigures) => growth(figures.earned, figures.previous);

  const statement: ReportRow[] = [];
  const line = (name: string, figures: MoneyFigures): ReportRow['cells'] => [
    name,
    pounds(figures.earned),
    pounds(figures.previous),
    pounds(figures.earned - figures.previous),
    share(figures),
    pounds(figures.lastYear),
    pounds(figures.year),
  ];
  const groups: number[] = [];
  for (const row of streams) {
    const { stream, total: own } = row;
    const lines = earningLines(row);
    const at = statement.length;
    groups.push(at);
    statement.push(
      {
        cells: line(text(`stream.${stream}`), own),
        look: 'group',
        adds: lines.map((_, index) => at + 1 + index),
      },
      ...lines.map(({ name, figures }) => ({ cells: line(name, figures) })),
    );
  }
  statement.push({ cells: line(text('statement.total'), total), look: 'total', adds: groups });

  const receipts = (rows: { name: string; payments: number; gross: number; refunds: number }[]) => {
    const all = rows.map(({ name, payments, gross, refunds }) => ({
      cells: [name, payments, pounds(gross), pounds(refunds), pounds(gross - refunds)],
    }));
    const { payments, gross, refunds } = total;
    return [
      ...all,
      totalRow(all, [
        text('receipts.total'),
        payments,
        pounds(gross),
        pounds(refunds),
        pounds(gross - refunds),
      ]),
    ];
  };
  const receiptColumns = (first: string): ReportTable['columns'] => [
    { label: text(`receipts.${first}`), kind: 'text' },
    { label: text('receipts.payments'), kind: 'count' },
    { label: text('receipts.gross'), kind: 'money' },
    { label: text('receipts.refunds'), kind: 'money' },
    { label: text('receipts.net'), kind: 'money', formula: '$3-$4' },
  ];
  const roll = ({ opening, received, earned, closing }: Finance['held']) =>
    [opening, received, earned, closing].map(pounds);
  const heldRows = streams.map(({ stream, held: own }) => ({
    cells: [text(`stream.${stream}`), ...roll(own)],
  }));
  const entries = ledger.map((row): ReportRow => ({
    cells: [
      `${f.clubDay(row.at)} ${f.clock(row.at)}`,
      text(`ledger.${row.kind}`),
      row.membershipNo,
      text(`stream.${row.stream}`),
      row.line,
      text(`method.${row.method}`),
      row.reference,
      pounds(row.piastres),
      row.id,
    ],
  }));
  const months = trend.map(({ month, earned, net }) => ({
    cells: [f.monthYear(month), pounds(earned), pounds(net)],
  }));
  const sumOf = (key: 'earned' | 'net') =>
    pounds(trend.reduce((sum, month) => sum + month[key], 0));

  return {
    club: report.club,
    title: text('file'),
    subtitle: f.dots(f.periodName(period), f.days({ from: period.from, to: until })),
    made: t('admin.reports.file.made', { at: f.moment(made.at), name: made.by }),
    page: (page, pages) => t('admin.reports.file.page', { page, pages }),
    highlights: [
      {
        label: text('kpi.earned'),
        value: money(total.earned),
        hint:
          grown === null
            ? text('kpi.noPrevious')
            : text('kpi.previous', { change: f.change(grown) }),
      },
      {
        label: text('kpi.net'),
        value: money(total.gross - total.refunds),
        hint: text('kpi.netHint', {
          gross: f.pounds(total.gross),
          refunds: f.pounds(total.refunds),
        }),
      },
      {
        label: text('kpi.held'),
        value: money(held.closing),
        hint: text('kpi.heldHint', { until: f.date(until) }),
      },
      {
        label: text('kpi.year'),
        value: money(total.year),
        hint: text('kpi.yearHint', { until: f.date(until) }),
      },
      {
        label: text('kpi.lastYear'),
        value: money(total.lastYear),
        hint: f.days(compared.lastYear),
      },
      {
        label: text('kpi.refunds'),
        value: money(total.refunds),
        hint: total.gross
          ? text('kpi.refundsHint', { share: f.percent(total.refunds / total.gross) })
          : undefined,
      },
    ],
    tables: [
      {
        title: text('statement.title'),
        sheet: text('sheet.statement'),
        note: f.dots(
          text('statement.note'),
          `${text('statement.previous')}: ${f.days(compared.previous)}`,
          `${text('statement.lastYear')}: ${f.days(compared.lastYear)}`,
        ),
        columns: [
          { label: text('statement.line'), kind: 'text', wide: 2.2 },
          { label: text('statement.now'), kind: 'money' },
          { label: text('statement.previous'), kind: 'money' },
          { label: text('statement.change'), kind: 'money', formula: '$2-$3' },
          {
            label: text('statement.percent'),
            kind: 'percent',
            wide: 0.8,
            formula: 'IF($3=0,0,$4/ABS($3))',
          },
          { label: text('statement.lastYear'), kind: 'money' },
          { label: text('statement.year'), kind: 'money' },
        ],
        rows: statement,
      },
      {
        title: text('trend.title'),
        sheet: text('sheet.trend'),
        columns: [
          { label: text('trend.month'), kind: 'text' },
          { label: text('kpi.earned'), kind: 'money' },
          { label: text('trend.net'), kind: 'money' },
        ],
        rows: [
          ...months,
          totalRow(months, [text('receipts.total'), sumOf('earned'), sumOf('net')]),
        ],
        bars: { column: 1, labels: trend.map(({ month }) => f.shortMonthYear(month)) },
      },
      {
        title: text('receipts.title'),
        sheet: text('sheet.receipts'),
        note: text('receipts.note'),
        columns: receiptColumns('stream'),
        rows: receipts(
          streams.map(({ stream, total: own }) => ({ ...own, name: text(`stream.${stream}`) })),
        ),
      },
      {
        title: text('receipts.byMethod'),
        sheet: text('sheet.methods'),
        note: text('receipts.note'),
        columns: receiptColumns('method'),
        rows: receipts(methods.map((row) => ({ ...row, name: text(`method.${row.method}`) }))),
      },
      {
        title: text('held.title'),
        sheet: text('sheet.held'),
        note: text('held.note'),
        columns: [
          { label: text('receipts.stream'), kind: 'text' },
          { label: text('held.opening'), kind: 'money' },
          { label: text('held.received'), kind: 'money' },
          { label: text('held.earned'), kind: 'money' },
          { label: text('held.closing'), kind: 'money', formula: '$2+$3-$4' },
        ],
        rows: [...heldRows, totalRow(heldRows, [text('held.total'), ...roll(held)])],
      },
      {
        title: text('open.title'),
        sheet: text('sheet.open'),
        note: f.dots(text('open.note'), text('open.balanceNote')),
        columns: [
          { label: text('open.item'), kind: 'text', wide: 3 },
          { label: text('open.count'), kind: 'count' },
          { label: text('open.amount'), kind: 'money' },
        ],
        rows: [
          { cells: [text('open.atClub'), open.atClub.count, pounds(open.atClub.piastres)] },
          { cells: [text('open.refunds'), open.refunds.count, pounds(open.refunds.piastres)] },
          {
            cells: [
              text('open.balance'),
              report.courtBalance.count,
              pounds(report.courtBalance.piastres),
            ],
          },
        ],
      },
      {
        title: text('ledger.title'),
        sheet: text('ledger.sheet'),
        note: text('ledger.note'),
        excelOnly: true,
        columns: [
          { label: text('ledger.date'), kind: 'text' },
          { label: text('ledger.kind'), kind: 'text', wide: 0.7 },
          { label: text('ledger.member'), kind: 'text' },
          { label: text('ledger.stream'), kind: 'text', wide: 1.2 },
          { label: text('ledger.line'), kind: 'text', wide: 2 },
          { label: text('ledger.method'), kind: 'text' },
          { label: text('ledger.reference'), kind: 'text', wide: 1.5 },
          { label: text('ledger.amount'), kind: 'money' },
          { label: text('ledger.id'), kind: 'text', wide: 2.1 },
        ],
        rows: [
          ...entries,
          totalRow(entries, [
            text('ledger.total'),
            ...Array<null>(6).fill(null),
            pounds(ledger.reduce((sum, { piastres }) => sum + piastres, 0)),
            null,
          ]),
        ],
      },
    ],
    notes: {
      title: text('notes.title'),
      lines: ['accrual', 'when', 'cancelled', 'check', 'compare', 'limits'].map((key) =>
        text(`notes.${key}`),
      ),
    },
  };
}
