import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Card, Tabs } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { addDays, calendarStates, type SeasonPage } from '@/shared';

const looks: Record<(typeof calendarStates)[number], string> = {
  TRAINING: 'bg-blue text-white',
  MATCH: 'bg-lime text-navy',
  CANCELLED: 'bg-red-tint text-red line-through',
  BREAK: 'bg-amber-tint text-amber',
};
/** What a day shows when it has more than one thing. */
const order = ['MATCH', 'TRAINING', 'CANCELLED', 'BREAK'];
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** One month of a team's season. A day with a session leads to it. */
export function SeasonCalendar({
  season,
  days,
  month: wanted,
  today,
  link,
}: {
  season: NonNullable<SeasonPage['season']>;
  days: SeasonPage['calendar'];
  month?: string;
  today: string;
  link: (month: string) => string;
}) {
  const t = useTranslations('admin.season');
  const months: string[] = [];
  for (let day = `${season.startsOn.slice(0, 7)}-01`; day <= season.endsOn;) {
    months.push(day.slice(0, 7));
    day = `${addDays(day, 31).slice(0, 7)}-01`;
  }
  const month =
    months.find((key) => key === wanted) ??
    months.find((key) => key === today.slice(0, 7)) ??
    months[0] ??
    '';
  const first = `${month}-01`;
  const cells: string[] = [];
  for (let day = first; day.startsWith(month); day = addDays(day, 1)) cells.push(day);
  // The week starts on Saturday.
  const gap = (weekdayOf(first) + 1) % 7;
  return (
    <Card title={t('calendar')}>
      <Tabs
        label={t('month')}
        current={month}
        items={months.map((key) => ({ key, label: f.month(key), href: link(key) }))}
      />
      <table className="w-full table-fixed border-separate border-spacing-1 text-center text-sm">
        <caption className="sr-only">{f.monthYear(month)}</caption>
        <thead>
          <tr>
            {[6, 0, 1, 2, 3, 4, 5].map((day) => (
              <th key={day} scope="col" className="pb-1 text-xs font-semibold text-steel">
                <abbr title={f.dayName(day)} className="no-underline">
                  {f.dayName(day).slice(0, 3)}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: Math.ceil((gap + cells.length) / 7) }, (_, week) => (
            <tr key={week}>
              {Array.from({ length: 7 }, (_, column) => {
                const day = cells[week * 7 + column - gap];
                if (!day) return <td key={column} />;
                const entries = days
                  .filter((entry) => entry.day === day)
                  .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
                const [entry] = entries;
                const look = cx(
                  'grid min-h-11 w-full place-items-center rounded-lg font-semibold md:min-h-18 md:content-start md:justify-items-start md:px-2 md:py-1.5 md:text-start',
                  entry ? looks[entry.state] : 'text-slate',
                  day === today && 'outline-2 outline-navy',
                );
                const words = entries
                  .map((one) =>
                    [t(`legend.${one.state}`), one.title, one.from && f.hour(one.from)]
                      .filter(Boolean)
                      .join(', '),
                  )
                  .join('; ');
                const body = (
                  <>
                    <span aria-hidden={Boolean(entry)}>{f.dayNumber(day)}</span>
                    {entry && (
                      <span
                        aria-hidden
                        className="w-full truncate text-xs leading-4 font-semibold max-md:hidden"
                      >
                        {entry.from && <b className="block">{f.hour(entry.from)}</b>}
                        {entry.title}
                      </span>
                    )}
                    {entry && <span className="sr-only">{`${f.fullDay(day)}: ${words}`}</span>}
                  </>
                );
                return (
                  <td key={column} className="p-0">
                    {entry?.sessionId ? (
                      <Link
                        href={`/admin/sessions/${entry.sessionId}`}
                        title={words}
                        className={look}
                      >
                        {body}
                      </Link>
                    ) : (
                      <span title={words || undefined} className={look}>
                        {body}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs">
        {calendarStates.map((state) => (
          <li key={state} className="flex items-center gap-2">
            <span aria-hidden className={cx('size-4 rounded', looks[state])} />
            {t(`legend.${state}`)}
          </li>
        ))}
      </ul>
    </Card>
  );
}
