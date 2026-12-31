import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Texts } from '@/components/texts';
import { LogOut } from '@/components/ui/action';
import { Logo } from '@/components/ui/logo';
import { Avatar } from '@/components/ui/parts';
import { HOME } from '@/lib/areas';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { personOf } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import type { Role } from '@/shared';
import { Frame, RoundLink, WIDTH } from './frame';
import { MainNav, type NavItem, SideMenu } from './nav';

const area = { COACH: 'coach', DOCTOR: 'doctor', ADMIN: 'admin', GATE: 'gate' } as const;

/** The navy header of an area for staff, with a tab for each of its pages. */
export async function StaffArea({
  role,
  items,
  children,
}: {
  role: Exclude<Role, 'MEMBER'>;
  /** The tabs, with their texts. */
  items: NavItem[];
  children: ReactNode;
}) {
  const actor = await requireRole(role);
  const [t, person, unread] = await Promise.all([
    getTranslations(),
    personOf(actor.userId),
    services().news.unread(actor),
  ]);
  const home = HOME[role];
  const bell = t('notifications.openUnread', { count: unread });
  const chip = (
    <span className="inline-flex min-h-6 items-center gap-1.5 rounded-full bg-navy-soft px-3 text-[11px] font-bold whitespace-nowrap text-lime uppercase">
      <span aria-hidden className="size-1.5 rounded-full bg-lime" />
      {t(`staff.shell.role.${role}`)}
    </span>
  );
  const about = f.dots(person.staffNo, person.teamName);
  return (
    <Frame
      header={
        <header className="on-navy sticky top-0 z-30 bg-navy text-white">
          <div className={cx(WIDTH, 'flex h-16 items-center gap-3')}>
            <SideMenu
              onNavy
              open={t('shell.menu')}
              close={t('shell.closeMenu')}
              label={t('shell.main')}
              groups={[
                { items },
                {
                  title: t('shell.account'),
                  items: [
                    {
                      href: `${home}/notifications`,
                      label: t('shell.notifications'),
                      icon: 'bell',
                    },
                    { href: `${home}/settings`, label: t('shell.settings'), icon: 'settings' },
                  ],
                },
              ]}
              footer={
                <LogOut className="min-h-11 rounded-lg border border-navy-line text-sm font-bold hover:bg-navy-soft">
                  {t('shell.logout')}
                </LogOut>
              }
            >
              <Logo on="navy" className="text-2xl" />
              <div className="mt-6 flex items-center gap-3">
                <Avatar name={person.fullName} tone="lime" />
                <div className="min-w-0 text-sm">
                  <p className="truncate font-bold">{person.fullName}</p>
                  <p className="text-xs text-mist">{about}</p>
                </div>
              </div>
              <div className="mt-3">{chip}</div>
            </SideMenu>
            <Link href={home} aria-label={t('staff.shell.start')} className="rounded-lg py-2">
              <Logo on="navy" className="text-[22px] sm:text-2xl" />
            </Link>
            <span className="max-sm:hidden">{chip}</span>
            <div className="ms-auto flex items-center gap-2">
              <RoundLink
                onNavy
                href={`${home}/notifications`}
                icon="bell"
                label={bell}
                dot={unread > 0}
              />
              <RoundLink
                onNavy
                href={`${home}/settings`}
                icon="settings"
                label={t('shell.settings')}
              />
              <div className="ms-2 flex items-center gap-3 max-lg:hidden">
                <Avatar name={person.fullName} tone="lime" />
                <div className="text-xs">
                  <p className="text-sm font-bold">{person.fullName}</p>
                  <p className="text-mist">{about}</p>
                </div>
                <LogOut className="min-h-11 min-w-24 rounded-lg border border-navy-line px-4 text-sm font-bold hover:bg-navy-soft">
                  {t('shell.logout')}
                </LogOut>
              </div>
            </div>
          </div>
          {items.length > 1 && (
            <div className="bg-navy-soft max-lg:hidden">
              <div className={WIDTH}>
                <MainNav items={items} label={t('shell.main')} look="staff" />
              </div>
            </div>
          )}
        </header>
      }
    >
      <Texts area={area[role]}>{children}</Texts>
    </Frame>
  );
}
