import { useTranslations } from 'next-intl';
import { Stat, Table } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import type { Operations } from '@/shared';

const sum = (values: number[] | undefined) =>
  values?.reduce((total, value) => total + value, 0) ?? 0;
const share = (part: number, whole: number) => (whole ? f.percent(part / whole) : '–');

/** The sums of the lists, for the page and for the files. */
export const activityTotals = ({ revenue, bookings, sports, trips }: Operations) => ({
  revenue: sum(revenue?.map(({ piastres }) => piastres)),
  bookings: sum(bookings?.map((row) => row.bookings)),
  hours: sum(bookings?.map((row) => row.hours)),
  open: sum(bookings?.map((row) => row.open)),
  cancelled: sum(bookings?.map((row) => row.cancelled)),
  requests: sum(sports?.map((row) => row.requests)),
  approved: sum(sports?.map((row) => row.approved)),
  seats: sum(trips?.map((row) => row.people)),
});

/** The sports where something happened, and the names of the others. */
export function activeSports(sports: NonNullable<Operations['sports']>) {
  const counts = (row: (typeof sports)[number]) =>
    row.requests + row.joined + row.left + row.players;
  return {
    active: sports.filter(counts),
    quiet: sports.filter((row) => !counts(row)).map(({ sport }) => sport),
  };
}

const Part = ({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) => (
  <section>
    <h3 className={cx('font-bold', !note && 'mb-3')}>{title}</h3>
    {note && <p className="mb-3 text-xs text-steel">{note}</p>}
    {children}
  </section>
);

/** The figures of a report about the club. Parts that were left out don't show. */
export function OperationsView({
  figures,
  before,
}: {
  figures: Operations;
  /** The period before. Saved reports have none. */
  before?: Operations;
}) {
  const all = useTranslations();
  const t = useTranslations('admin.reports');
  const { members, revenue, attendance, visitors, bookings, sports, trips, equipment } = figures;
  const money = (piastres: number) => all('common.money', { amount: f.pounds(piastres) });
  const total = activityTotals(figures);
  const earlier = before && activityTotals(before);
  const squads = sports && activeSports(sports);
  const was = (value: string | number | undefined) =>
    value === undefined ? undefined : t('was', { value });
  const most = Math.max(1, ...(revenue ?? []).map(({ piastres }) => piastres));
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {members && (
          <Stat
            icon="users"
            label={t('joined')}
            value={members.joined}
            hint={f.dots(was(before?.members?.joined), `${t('active')}: ${members.active}`)}
          />
        )}
        {members?.renewed !== undefined && (
          <Stat
            icon="card"
            label={t('renewed')}
            value={members.renewed}
            hint={f.dots(
              was(before?.members?.renewed),
              Boolean(members.switched) && `${t('switched')}: ${members.switched}`,
            )}
          />
        )}
        {revenue && (
          <Stat
            icon="card"
            tone="lime"
            label={t('revenue')}
            value={money(total.revenue)}
            hint={earlier && was(money(earlier.revenue))}
          />
        )}
        {bookings && (
          <Stat
            icon="court"
            label={t('courtBookings')}
            value={total.bookings}
            hint={f.dots(was(earlier?.bookings), t('courtHours', { hours: total.hours }))}
          />
        )}
        {sports && (
          <Stat
            icon="ball"
            label={t('registrations')}
            value={total.requests}
            hint={f.dots(was(earlier?.requests), t('approvedOf', { count: total.approved }))}
          />
        )}
        {trips && (
          <Stat icon="bus" label={t('seats')} value={total.seats} hint={was(earlier?.seats)} />
        )}
        {attendance && (
          <Stat
            icon="check"
            label={t('attendance')}
            value={share(attendance.attended, attendance.total)}
            hint={f.dots(
              Boolean(before?.attendance?.total) &&
                before?.attendance &&
                was(share(before.attendance.attended, before.attendance.total)),
              attendance.sessions
                ? t('sessions', { count: attendance.sessions })
                : t('noAttendance'),
            )}
          />
        )}
        {attendance?.matches !== undefined && (
          <Stat
            icon="trophy"
            label={t('matches')}
            value={attendance.matches}
            hint={was(before?.attendance?.matches)}
          />
        )}
        {visitors && (
          <Stat
            icon="qr"
            label={t('visitors')}
            value={visitors.admitted}
            hint={f.dots(was(before?.visitors?.admitted), t('denied', { count: visitors.denied }))}
          />
        )}
        {equipment && (
          <Stat
            icon="clipboard"
            label={t('equipment')}
            value={equipment.requests}
            hint={f.dots(
              was(before?.equipment?.requests),
              t('ordered', { count: equipment.ordered }),
            )}
          />
        )}
      </div>
      {bookings && (
        <Part title={t('part.BOOKINGS')}>
          {bookings.length ? (
            <Table
              label={t('part.BOOKINGS')}
              head={(['court', 'bookings', 'hours', 'open', 'use', 'cancelled'] as const).map(
                (key) => t(`columns.${key}`),
              )}
            >
              {bookings.map((row) => (
                <tr key={row.court}>
                  <td className="font-bold">{row.court}</td>
                  <td>{row.bookings}</td>
                  <td>{row.hours}</td>
                  <td>{row.open.toLocaleString('en')}</td>
                  <td>{share(row.hours, row.open)}</td>
                  <td>{row.cancelled}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td>{t('total')}</td>
                <td>{total.bookings}</td>
                <td>{total.hours}</td>
                <td>{total.open.toLocaleString('en')}</td>
                <td>{share(total.hours, total.open)}</td>
                <td>{total.cancelled}</td>
              </tr>
            </Table>
          ) : (
            <p className="text-sm text-steel">{t('noCourts')}</p>
          )}
        </Part>
      )}
      {squads && (
        <Part title={t('part.SPORTS')}>
          {squads.active.length > 0 && (
            <Table
              label={t('part.SPORTS')}
              head={(
                ['sport', 'requests', 'approved', 'waiting', 'joined', 'left', 'players'] as const
              ).map((key) => t(`columns.${key}`))}
            >
              {squads.active.map((row) => (
                <tr key={row.sport}>
                  <td className="font-bold">{row.sport}</td>
                  <td>{row.requests}</td>
                  <td>{row.approved}</td>
                  <td>{row.waiting}</td>
                  <td>{row.joined}</td>
                  <td>{row.left}</td>
                  <td>{row.players}</td>
                </tr>
              ))}
            </Table>
          )}
          {squads.quiet.length > 0 && (
            <p className="mt-3 text-sm text-steel">
              {t('quiet', { names: squads.quiet.join(', ') })}
            </p>
          )}
        </Part>
      )}
      {trips && (
        <Part title={t('part.TRIPS')}>
          {trips.length ? (
            <Table
              label={t('part.TRIPS')}
              head={(['trip', 'starts', 'bookings', 'people', 'cancelled', 'full'] as const).map(
                (key) => t(`columns.${key}`),
              )}
            >
              {trips.map((row) => (
                <tr key={`${row.trip}${row.startsOn}`}>
                  <td className="font-bold">{row.trip}</td>
                  <td>{f.date(row.startsOn)}</td>
                  <td>{row.bookings}</td>
                  <td>{row.people}</td>
                  <td>{row.cancelled}</td>
                  <td>
                    {row.taken} / {row.capacity}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-sm text-steel">{t('noTrips')}</p>
          )}
        </Part>
      )}
      {revenue && (
        <Part title={t('bySource')} note={t('revenueNote')}>
          {revenue.length ? (
            <ul className="space-y-3 text-sm">
              {[...revenue]
                .sort((a, b) => b.piastres - a.piastres)
                .map(({ purpose, piastres }) => (
                  <li key={purpose}>
                    <p className="mb-1 flex justify-between gap-4">
                      <span>{all(`payments.purpose.${purpose}`)}</span>
                      <span className="font-bold">{money(piastres)}</span>
                    </p>
                    <div aria-hidden className="h-3">
                      <div
                        className="h-full min-w-0.5 rounded-e bg-blue"
                        style={{ width: `${(Math.max(piastres, 0) / most) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-sm text-steel">{t('noRevenue')}</p>
          )}
        </Part>
      )}
    </div>
  );
}
