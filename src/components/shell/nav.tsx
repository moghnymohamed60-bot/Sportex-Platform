'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icon-names';
import { cx } from '@/lib/cx';

export interface NavItem {
  href: string;
  label: string;
  /** Other addresses that belong to this item. */
  also?: string[];
  icon?: IconName;
  /** The pages below it do not belong to it. */
  exact?: boolean;
}
const inside = (path: string, start: string) => path === start || path.startsWith(`${start}/`);

/** The item with the longest address that fits, so /coach does not win over /coach/plan. */
function currentOf(items: NavItem[], path: string) {
  let best: { href: string; length: number } | undefined;
  for (const { href, also = [], exact } of items) {
    for (const start of [href, ...also]) {
      if ((exact ? path === start : inside(path, start)) && start.length > (best?.length ?? 0)) {
        best = { href, length: start.length };
      }
    }
  }
  return best?.href;
}

export function MainNav({
  items,
  label,
  look,
}: {
  items: NavItem[];
  label: string;
  look: 'member' | 'staff';
}) {
  const current = currentOf(items, usePathname());
  const styles = {
    member: {
      list: 'flex h-full gap-1 xl:gap-4',
      link: 'px-4 border-b-4 text-base',
      on: 'border-lime font-extrabold text-navy',
      off: 'border-transparent text-slate hover:text-navy',
    },
    staff: {
      list: 'flex h-12 gap-1 overflow-x-auto',
      link: 'px-3 border-b-[3px] text-[13px] whitespace-nowrap',
      on: 'border-lime font-bold text-white',
      off: 'border-transparent text-mist hover:text-white',
    },
  }[look];
  return (
    <nav aria-label={label} className={look === 'member' ? 'h-full' : ''}>
      <ul className={styles.list}>
        {items.map(({ href, label }) => (
          <li key={href} className="h-full">
            <Link
              href={href}
              aria-current={href === current ? 'page' : undefined}
              className={cx(
                'flex h-full items-center pt-1',
                styles.link,
                href === current ? styles.on : styles.off,
              )}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The menu for narrow screens. It slides over the page and keeps the focus inside. */
export function SideMenu({
  groups,
  open,
  close,
  label,
  onNavy,
  children,
  footer,
}: {
  groups: { title?: string; items: NavItem[] }[];
  open: string;
  close: string;
  label: string;
  /** The button stands on the navy staff header. */
  onNavy?: boolean;
  /** Who is logged in. */
  children: ReactNode;
  footer: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const [shown, setShown] = useState(false);
  const current = currentOf(
    groups.flatMap((group) => group.items),
    path,
  );
  useEffect(() => {
    if (shown) ref.current?.showModal();
    else ref.current?.close();
  }, [shown]);
  const hide = () => setShown(false);
  return (
    <>
      <button
        type="button"
        aria-label={open}
        aria-haspopup="dialog"
        onClick={() => setShown(true)}
        className={cx(
          'grid size-11 shrink-0 place-items-center rounded-lg lg:hidden',
          onNavy ? 'text-white hover:bg-navy-soft' : 'text-navy hover:bg-bg',
        )}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-6" stroke="currentColor" fill="none">
          <path d="M4 6h16M4 12h16M4 18h16" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      <dialog
        ref={ref}
        aria-label={label}
        onCancel={hide}
        onClose={hide}
        onClick={(event) => {
          if (event.target === event.currentTarget) hide();
        }}
        className="on-navy fixed inset-y-0 start-0 m-0 h-dvh max-h-none w-70 max-w-[85vw] bg-night text-white open:flex"
      >
        <div className="flex min-h-full w-full flex-col overflow-y-auto px-5 py-5">
          <button
            type="button"
            aria-label={close}
            onClick={hide}
            className="-me-2 -mt-1 grid size-11 place-items-center self-end rounded-lg text-2xl text-mist hover:text-white"
          >
            ×
          </button>
          {children}
          <nav aria-label={label} className="mt-4 grow">
            {groups.map(({ title, items }, index) => (
              <div key={index} className="mb-4">
                {title && (
                  <p className="px-3 pb-1 text-xs font-bold text-mist uppercase">{title}</p>
                )}
                <ul>
                  {items.map(({ href, label, icon }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={hide}
                        aria-current={href === current ? 'page' : undefined}
                        className={cx(
                          'flex min-h-11 items-center gap-3 rounded-e-lg border-s-[5px] px-3 text-sm',
                          href === current
                            ? 'border-lime bg-navy-soft font-bold'
                            : 'border-transparent text-mist hover:text-white',
                        )}
                      >
                        {icon && <Icon name={icon} />}
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          {footer}
        </div>
      </dialog>
    </>
  );
}
