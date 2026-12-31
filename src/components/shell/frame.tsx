import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icon-names';
import { cx } from '@/lib/cx';

/** The width of everything on a page: 1100 px of content at most. */
export const WIDTH = 'mx-auto w-full max-w-287 px-4 sm:px-6';

/** What is around every page of someone who is logged in. */
export function Frame({ header, children }: { header: ReactNode; children: ReactNode }) {
  const t = useTranslations();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#page"
        className="fixed start-4 top-2 z-50 -translate-y-20 rounded-lg bg-navy px-4 py-3 font-bold text-white focus:translate-y-0"
      >
        {t('common.skip')}
      </a>
      {header}
      {/* The footer starts below the first screen, so it never jumps when a page has loaded. */}
      <main
        id="page"
        tabIndex={-1}
        className={cx(WIDTH, 'min-h-[calc(100dvh-4rem)] grow pt-3 pb-12 outline-none')}
      >
        {children}
      </main>
      <footer className="border-t border-border bg-white">
        <div
          className={cx(
            WIDTH,
            'flex flex-wrap items-center justify-between gap-x-6 py-3 text-xs text-steel',
          )}
        >
          <p>{t('shell.copyright')}</p>
          <nav aria-label={t('shell.footer')}>
            <ul className="flex flex-wrap gap-x-5">
              {(
                [
                  ['/about', 'about.title'],
                  ['/privacy', 'privacy.title'],
                  ['/credits', 'entry.credits'],
                ] as const
              ).map(([href, key]) => (
                <li key={href}>
                  <Link href={href} className="flex min-h-11 items-center hover:underline">
                    {t(key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** A round button in the header, with a dot when something is new. */
export function RoundLink({
  href,
  icon,
  label,
  dot,
  onNavy,
}: {
  href: string;
  icon: IconName;
  label: string;
  dot?: boolean;
  onNavy?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cx(
        'relative grid size-11 shrink-0 place-items-center rounded-full',
        onNavy ? 'bg-navy-soft text-white hover:bg-navy-line' : 'bg-bg text-navy hover:bg-tint',
      )}
    >
      <Icon name={icon} />
      {dot && (
        <span
          className={cx(
            'absolute end-2.5 top-2.5 size-2.5 rounded-full border-2',
            onNavy ? 'border-navy bg-lime' : 'border-white bg-blue',
          )}
        />
      )}
    </Link>
  );
}
