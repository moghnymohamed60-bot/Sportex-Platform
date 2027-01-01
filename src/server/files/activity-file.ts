import type { useTranslations } from 'next-intl';
import { activeSports, activityTotals } from '@/components/admin/operations';
import * as f from '@/lib/format';
import type { Operations } from '@/shared';
import { totalRow, type Made } from './finance-file';
import type { ReportFile, ReportTable } from './report-file';

type Translate = ReturnType<typeof useTranslations<never>>;

/** The report about everything that happened in the club, as tables. */
export function activityFile(
  t: Translate,
  {
    club,
    period,
    figures,
    before,
    made,
  }: { club: string; period: string; figures: Operations; before: Operations; made: Made },
): ReportFile {
  const text = (key: string, values?: Record<string, string | number>) =>
    t(`admin.reports.${key}`, values);
  const now = activityTotals(figures);
  const was = activityTotals(before);
  const { members, attendance, visitors, equipment, bookings, sports, trips, revenue } = figures;
  const rate = (part = 0, whole = 0) => (whole ? part / whole : 0);

  const counts: [string, number | undefined, number | undefined][] = [
    ['joined', members?.joined, before.members?.joined],
    ['renewed', members?.renewed, before.members?.renewed],
    ['switched', members?.switched, before.members?.switched],
    ...(bookings
      ? [['courtBookings', now.bookings, was.bookings] as [string, number, number]]
      : []),
    ...(sports ? [['registrations', now.requests, was.requests] as [string, number, number]] : []),
    ...(trips ? [['seats', now.seats, was.seats] as [string, number, number]] : []),
    ['sessionsHeld', attendance?.sessions, before.attendance?.sessions],
    ['matches', attendance?.matches, before.attendance?.matches],
    ['invited', visitors?.invited, before.visitors?.invited],
    ['visitors', visitors?.admitted, before.visitors?.admitted],
    ['deniedTitle', visitors?.denied, before.visitors?.denied],
    ['equipment', equipment?.requests, before.equipment?.requests],
  ];
  const summary = counts.flatMap(([key, value, earlier = 0]) =>
    value === undefined ? [] : [{ cells: [text(key), value, earlier, value - earlier] }],
  );
  const column = (key: string) => text(`columns.${key}`);
  const count = (key: string) => ({ label: column(key), kind: 'count' as const });
  const tables: ReportTable[] = [];
  if (summary.length)
    tables.push({
      title: text('file.measures'),
      sheet: text('file.measures'),
      columns: [
        { label: column('measure'), kind: 'text' },
        count('now'),
        count('before'),
        { ...count('change'), formula: '$2-$3' },
      ],
      rows: summary,
    });
  if (bookings) {
    const rows = bookings.map((row) => ({
      cells: [
        row.court,
        row.bookings,
        row.hours,
        row.open,
        rate(row.hours, row.open),
        row.cancelled,
      ],
    }));
    tables.push({
      title: text('part.BOOKINGS'),
      sheet: text('part.BOOKINGS'),
      columns: [
        { label: column('court'), kind: 'text' },
        count('bookings'),
        count('hours'),
        count('open'),
        { label: column('use'), kind: 'percent', formula: 'IF($4=0,0,$3/$4)' },
        count('cancelled'),
      ],
      rows: [
        ...rows,
        totalRow(rows, [
          text('total'),
          now.bookings,
          now.hours,
          now.open,
          rate(now.hours, now.open),
          now.cancelled,
        ]),
      ],
    });
  }
  if (sports) {
    const keys = ['requests', 'approved', 'waiting', 'joined', 'left', 'players'] as const;
    const { active, quiet } = activeSports(sports);
    const rows = active.map((row) => ({ cells: [row.sport, ...keys.map((key) => row[key])] }));
    tables.push({
      title: text('part.SPORTS'),
      sheet: text('part.SPORTS'),
      note: quiet.length ? text('quiet', { names: quiet.join(', ') }) : undefined,
      columns: [{ label: column('sport'), kind: 'text' }, ...keys.map(count)],
      rows: [
        ...rows,
        totalRow(rows, [
          text('total'),
          ...keys.map((key) => sports.reduce((sum, row) => sum + row[key], 0)),
        ]),
      ],
    });
  }
  if (trips)
    tables.push({
      title: text('part.TRIPS'),
      sheet: text('part.TRIPS'),
      note: trips.length ? undefined : text('noTrips'),
      columns: [
        { label: column('trip'), kind: 'text', wide: 2.5 },
        { label: column('starts'), kind: 'text', wide: 1.4 },
        count('bookings'),
        count('people'),
        count('cancelled'),
        { label: column('full'), kind: 'text', wide: 1.2 },
      ],
      rows: trips.map((row) => ({
        cells: [
          row.trip,
          f.date(row.startsOn),
          row.bookings,
          row.people,
          row.cancelled,
          `${row.taken} / ${row.capacity}`,
        ],
      })),
    });
  if (revenue) {
    const rows = revenue.map(({ purpose, piastres }) => ({
      cells: [t(`payments.purpose.${purpose}`), piastres / 100],
    }));
    tables.push({
      title: text('bySource'),
      sheet: text('part.REVENUE'),
      note: text('revenueNote'),
      columns: [
        { label: column('source'), kind: 'text' },
        { label: column('amount'), kind: 'money' },
      ],
      rows: [...rows, totalRow(rows, [text('total'), now.revenue / 100])],
    });
  }
  const money = (piastres: number) => t('common.money', { amount: f.pounds(piastres) });
  const earlier = (value: string | number) => text('was', { value });
  return {
    club,
    title: text('file.title'),
    subtitle: f.dots(period, figures.sport ?? text('all')),
    made: text('file.made', { at: f.moment(made.at), name: made.by }),
    page: (page, pages) => text('file.page', { page, pages }),
    highlights: [
      ...(members ? [{ label: text('active'), value: String(members.active) }] : []),
      ...(revenue
        ? [
            {
              label: text('revenue'),
              value: money(now.revenue),
              hint: earlier(money(was.revenue)),
            },
          ]
        : []),
      ...(attendance
        ? [
            {
              label: text('attendance'),
              value: f.percent(rate(attendance.attended, attendance.total)),
              hint: before.attendance?.total
                ? earlier(f.percent(rate(before.attendance.attended, before.attendance.total)))
                : undefined,
            },
          ]
        : []),
    ],
    tables,
    notes: {
      title: text('file.notes'),
      lines: ['n1', 'n2', 'n3', 'n4'].map((key) => text(`file.${key}`)),
    },
  };
}
