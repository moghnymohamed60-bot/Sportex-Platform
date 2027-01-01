import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { Icon } from './icon';
import type { IconName } from './icon-names';

export type Tone = 'grey' | 'blue' | 'lime' | 'amber' | 'red' | 'navy';
const tones: Record<Tone, string> = {
  grey: 'bg-bg text-slate',
  blue: 'bg-tint text-ink',
  lime: 'bg-lime-tint text-lime-dark',
  amber: 'bg-amber-tint text-amber',
  red: 'bg-red-tint text-red',
  navy: 'bg-navy text-white',
};

export const Chip = ({ tone = 'blue', children }: { tone?: Tone; children: ReactNode }) => (
  <span
    className={cx(
      'inline-flex min-h-6 items-center rounded-full px-3 py-0.5 text-xs font-bold whitespace-nowrap',
      tones[tone],
    )}
  >
    {children}
  </span>
);

interface PageHeadProps {
  /** The way here, without the page itself. */
  trail?: { label: string; href: string }[];
  title: string;
  /** A shorter name for the trail. */
  here?: string;
  subtitle?: ReactNode;
  /** Buttons beside the title. */
  children?: ReactNode;
}
export function PageHead({ trail = [], title, here = title, subtitle, children }: PageHeadProps) {
  const t = useTranslations('common');
  return (
    <header className="mb-6 pt-2 sm:mb-8">
      <nav aria-label={t('trail')}>
        <ol className="flex flex-wrap text-xs text-slate">
          {trail.map(({ label, href }) => (
            <li key={href}>
              <Link href={href} className="inline-block py-1 hover:text-ink hover:underline">
                {label}
              </Link>
              <span aria-hidden className="px-1.5">
                /
              </span>
            </li>
          ))}
          <li aria-current="page" className="py-1">
            {here}
          </li>
        </ol>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl leading-snug font-bold sm:text-[28px]">{title}</h1>
          {subtitle && <p className="text-sm text-slate">{subtitle}</p>}
        </div>
        {children && <div className="flex flex-wrap gap-3">{children}</div>}
      </div>
    </header>
  );
}

const surface = 'min-w-0 rounded-card border border-border bg-white shadow-card';
/** A plain white card. `title` adds a heading inside it. */
export function Card({
  title,
  note,
  aside,
  className,
  children,
}: {
  title?: ReactNode;
  note?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const id = useId();
  if (!title) return <div className={cx(surface, 'p-5 sm:p-6', className)}>{children}</div>;
  return (
    <section aria-labelledby={id} className={cx(surface, 'p-5 sm:p-6', className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={id} className="text-lg font-bold">
            {title}
          </h2>
          {note && <p className="text-sm text-steel">{note}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A heading on the page background, with what belongs to it. */
export function Section({
  title,
  aside,
  className,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cx('mt-8 first:mt-0', className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-bold sm:text-xl">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const tiles = {
  blue: 'bg-tint text-ink',
  lime: 'bg-lime-tint text-navy',
  red: 'bg-red-tint text-red',
  navy: 'bg-navy text-white',
};
export const IconTile = ({
  icon,
  tone = 'blue',
}: {
  icon: IconName;
  tone?: keyof typeof tiles;
}) => (
  <span className={cx('grid size-12 shrink-0 place-items-center rounded-xl', tiles[tone])}>
    <Icon name={icon} className="size-6" />
  </span>
);

/** A white card that leads somewhere: icon, name, one line and an arrow. */
export function LinkCard({
  href,
  icon,
  tone,
  title,
  text,
}: {
  href: string;
  icon: IconName;
  tone?: keyof typeof tiles;
  title: string;
  text?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cx(surface, 'flex min-h-21 items-center gap-4 p-4 hover:border-blue')}
    >
      <IconTile icon={icon} tone={tone} />
      <span className="min-w-0 grow">
        <span className="block font-semibold">{title}</span>
        {text && <span className="block text-xs text-steel">{text}</span>}
      </span>
      <Icon name="chevron" className="size-5 text-steel" />
    </Link>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: IconName;
  tone?: keyof typeof tiles;
  href?: string;
}) {
  const body = (
    <>
      {icon && <IconTile icon={icon} tone={tone} />}
      <span>
        <span className="block text-xs text-steel">{label}</span>
        <span className="block text-2xl leading-tight font-bold">{value}</span>
        {hint && <span className="block text-xs text-steel">{hint}</span>}
      </span>
    </>
  );
  const look = cx(surface, 'flex items-center gap-4 p-4');
  return href ? (
    <Link href={href} className={cx(look, 'hover:border-blue')}>
      {body}
    </Link>
  ) : (
    <div className={look}>{body}</div>
  );
}

/** Names with their values. An empty value leaves the line out. */
export const Facts = ({
  items,
  columns = 1,
}: {
  items: [label: string, value: ReactNode][];
  columns?: 1 | 2 | 3;
}) => (
  <dl
    className={cx(
      columns === 1
        ? 'divide-y divide-border text-sm'
        : cx('grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2', columns === 3 && 'lg:grid-cols-3'),
    )}
  >
    {items.map(([label, value]) =>
      value === null || value === undefined || value === '' || value === false ? null : (
        <div
          key={label}
          className={columns === 1 ? 'flex justify-between gap-6 py-2.5 first:pt-0 last:pb-0' : ''}
        >
          <dt className="text-steel">{label}</dt>
          <dd className={cx('font-semibold', columns === 1 && 'text-end')}>{value}</dd>
        </div>
      ),
    )}
  </dl>
);

export function Avatar({
  name,
  photo,
  tone = 'blue',
  className = 'size-10 text-sm',
}: {
  name: string;
  photo?: string | null;
  tone?: 'blue' | 'tint' | 'lime' | 'navy';
  className?: string;
}) {
  const colours = {
    blue: 'bg-blue text-white',
    tint: 'bg-tint text-ink',
    lime: 'bg-lime text-navy',
    navy: 'bg-navy text-white',
  };
  return photo ? (
    // The signed address changes, so the image optimiser has nothing to keep.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo}
      alt=""
      width={96}
      height={96}
      className={cx('shrink-0 rounded-full object-cover', className)}
    />
  ) : (
    <span
      aria-hidden
      className={cx(
        'grid shrink-0 place-items-center rounded-full font-bold',
        colours[tone],
        className,
      )}
    >
      {f.initials(name)}
    </span>
  );
}

export const Empty = ({
  title,
  text,
  icon = 'none',
  children,
}: {
  title: string;
  text?: string;
  icon?: IconName;
  children?: ReactNode;
}) => (
  <div className="flex flex-col items-center px-4 py-10 text-center">
    <IconTile icon={icon} />
    <p className="mt-3 font-bold">{title}</p>
    {text && <p className="max-w-md text-sm text-steel">{text}</p>}
    {children && <div className="mt-4 flex flex-wrap justify-center gap-3">{children}</div>}
  </div>
);

/** The start time of a session in a blue square. */
export function TimeTile({ at, tone = 'blue' }: { at: string; tone?: 'blue' | 'navy' }) {
  const [clock, half] = f.time(at).split(' ');
  return (
    <span
      className={cx(
        'grid size-16 shrink-0 content-center rounded-xl text-center font-bold text-white',
        tone === 'blue' ? 'bg-blue' : 'bg-navy',
      )}
    >
      <span className="text-lg leading-6">{clock}</span>
      <span className="text-xs">{half}</span>
    </span>
  );
}

/** The views of one page. The current one is in the address, so it can be linked to. */
export const Tabs = ({
  label,
  items,
  current,
}: {
  label: string;
  items: { key: string; label: string; href: string; count?: number }[];
  current: string;
}) => (
  <nav aria-label={label} className="mb-5 flex gap-1 overflow-x-auto border-b border-border">
    {items.map((item) => (
      <Link
        key={item.key}
        href={item.href}
        aria-current={item.key === current ? 'page' : undefined}
        className={cx(
          'flex min-h-11 shrink-0 items-center gap-2 border-b-4 px-4 pt-1 text-sm',
          item.key === current
            ? 'border-lime font-bold text-navy'
            : 'border-transparent font-medium text-slate hover:text-navy',
        )}
      >
        {item.label}
        {item.count !== undefined && item.count > 0 && <Chip>{item.count}</Chip>}
      </Link>
    ))}
  </nav>
);

export function Notice({ tone = 'blue', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div className={cx('flex items-start gap-2 rounded-xl px-4 py-3 text-sm', tones[tone])}>
      <Icon
        name={tone === 'red' || tone === 'amber' ? 'alert' : 'info'}
        className="mt-0.5 size-5"
      />
      <div className="grow">{children}</div>
    </div>
  );
}

/** The last screen of a workflow. */
export function Success({
  title,
  text,
  tone = 'blue',
  icon = 'check',
  children,
  actions,
}: {
  title: string;
  text?: ReactNode;
  tone?: 'blue' | 'red' | 'lime';
  icon?: IconName;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const circle = {
    blue: 'bg-blue text-white',
    red: 'bg-red text-white',
    lime: 'bg-lime text-navy',
  };
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center py-6 text-center">
      <span className={cx('grid size-24 place-items-center rounded-full', circle[tone])}>
        <Icon name={icon} className="size-12" />
      </span>
      <h1 className="mt-6 text-2xl font-bold sm:text-[28px]">{title}</h1>
      {text && <p className="mt-2 text-slate">{text}</p>}
      {children && <div className="mt-6 w-full text-start">{children}</div>}
      {actions && <div className="mt-6 flex w-full flex-wrap justify-center gap-3">{actions}</div>}
    </div>
  );
}

/** A table that scrolls sideways on a narrow screen instead of breaking the page. */
export const Table = ({
  label,
  head,
  children,
}: {
  label: string;
  head: ReactNode[];
  children: ReactNode;
}) => (
  <div
    className="relative -mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6"
    tabIndex={0}
    role="region"
    aria-label={label}
  >
    <table className="w-full min-w-max border-collapse text-sm [&_td]:border-t [&_td]:border-border [&_td]:py-3 [&_td]:pe-6 [&_td:last-child]:pe-0 [&_th]:pb-2 [&_th]:pe-6 [&_th:last-child]:pe-0 [&_th]:text-start [&_th]:text-xs [&_th]:font-semibold [&_th]:text-steel">
      <thead>
        <tr>
          {head.map((cell, index) => (
            <th key={index} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

export const Meter = ({
  value,
  label,
  tone = 'bg-blue',
}: {
  /** 0 to 100. */
  value: number;
  label: string;
  tone?: string;
}) => (
  <div
    role="meter"
    aria-label={label}
    aria-valuenow={value}
    aria-valuemin={0}
    aria-valuemax={100}
    className="h-2 overflow-hidden rounded-full bg-border"
  >
    <div className={cx('h-full rounded-full', tone)} style={{ width: `${value}%` }} />
  </div>
);

export function Skeleton({ rows = 3 }: { rows?: number }) {
  const t = useTranslations('common');
  return (
    <div role="status" className="animate-pulse space-y-4 pt-4">
      <p className="sr-only">{t('loading')}</p>
      <div className="h-8 w-56 rounded-lg bg-border" />
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-28 rounded-card bg-border" />
      ))}
    </div>
  );
}
