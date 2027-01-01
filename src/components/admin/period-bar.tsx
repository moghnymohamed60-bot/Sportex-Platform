import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { movePeriod, type Period, periodKinds, periodOn } from '@/shared';

const SHOWN = { month: 24, quarter: 8, year: 5 };

/** The two reports of the office share the same choice of a month, a quarter or a year. */
export function PeriodBar({
  path,
  period,
  today,
  keep = {},
  note,
  children,
}: {
  path: string;
  /** Null when other days are shown. */
  period: Period | null;
  today: string;
  /** What else is in the address and has to stay there. */
  keep?: Record<string, string>;
  note: string;
  children?: React.ReactNode;
}) {
  const t = useTranslations('admin.reports.period');
  const current = period ?? periodOn('month', today);
  const href = ({ by, at }: Period) => `${path}?${new URLSearchParams({ by, at, ...keep })}`;
  const newest = periodOn(current.by, today);
  const choices = Array.from({ length: SHOWN[current.by] }, (_, index) =>
    movePeriod(newest, -index),
  );
  if (!choices.some(({ at }) => at === current.at)) choices.push(current);
  const day = current.to < today ? current.to : today;
  const step = (by: number) => {
    const other = movePeriod(current, by);
    const off = !period || other.from > today;
    const label = t(by < 0 ? 'previous' : 'next', { name: f.periodName(other) });
    const look = 'grid size-12 shrink-0 place-items-center rounded-xl border border-border';
    const icon = <Icon name="chevron" className={cx('size-5', by < 0 && 'rotate-180')} />;
    return off ? (
      <span aria-hidden className={cx(look, 'text-steel opacity-40')}>
        {icon}
      </span>
    ) : (
      <Link
        href={href(other)}
        aria-label={label}
        title={label}
        className={cx(look, 'bg-white text-ink hover:border-blue')}
      >
        {icon}
      </Link>
    );
  };
  return (
    <Card className="mb-5 print:hidden">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <nav aria-label={t('title')} className="flex w-full rounded-xl bg-bg p-1 sm:w-auto">
          {periodKinds.map((by) => {
            const here = period?.by === by;
            return (
              <Link
                key={by}
                href={href(periodOn(by, day))}
                aria-current={here ? 'page' : undefined}
                className={cx(
                  'flex min-h-11 grow items-center justify-center rounded-lg px-4 text-sm',
                  here ? 'bg-navy font-bold text-white' : 'font-medium text-slate hover:text-navy',
                )}
              >
                {t(by)}
              </Link>
            );
          })}
        </nav>
        <form
          key={current.at}
          action={path}
          className="flex w-full min-w-0 flex-wrap items-end gap-2 sm:w-auto sm:flex-nowrap"
        >
          <input type="hidden" name="by" value={current.by} />
          {Object.entries(keep).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {step(-1)}
          <Select
            name="at"
            label={t('pick')}
            hideLabel
            defaultValue={current.at}
            className="min-w-0 flex-1 sm:w-48 sm:flex-none"
          >
            {choices.map((choice) => (
              <option key={choice.at} value={choice.at}>
                {f.periodName(choice)}
              </option>
            ))}
          </Select>
          {step(1)}
          <Button type="submit" variant="outline" size="lg" className="w-full sm:w-auto">
            {t('show')}
          </Button>
        </form>
      </div>
      <p className="mt-4 text-sm text-steel">{note}</p>
      {children}
    </Card>
  );
}
