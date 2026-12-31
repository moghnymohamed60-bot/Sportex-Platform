import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Frame, RoundLink, WIDTH } from '@/components/shell/frame';
import { MainNav, type NavItem, SideMenu } from '@/components/shell/nav';
import { Texts } from '@/components/texts';
import { LogOut } from '@/components/ui/action';
import { buttonClass } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { Avatar } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import { personOf } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireRole('MEMBER');
  const t = await getTranslations();
  const [person, unread] = await Promise.all([
    personOf(actor.userId),
    services().news.unread(actor),
  ]);
  const main: NavItem[] = [
    { href: '/home', label: t('shell.home'), also: ['/news'], icon: 'home' },
    {
      href: '/services',
      label: t('shell.services'),
      also: [
        ...['/book', '/bookings', '/trips', '/register', '/visitors'],
        ...['/schedule', '/dashboard', '/standings', '/recovery'],
      ],
      icon: 'grid',
    },
    { href: '/payments', label: t('shell.payments'), icon: 'card' },
    {
      href: '/profile',
      label: t('shell.profile'),
      also: ['/family', '/membership', '/my-data', '/delete-account'],
      icon: 'user',
    },
  ];
  const [home, ...spaces] = main as [NavItem, ...NavItem[]];
  const bell = t('notifications.openUnread', { count: unread });
  return (
    <Frame
      header={
        <header className="sticky top-0 z-30 border-b border-border bg-white">
          <div className={cx(WIDTH, 'flex h-18 items-center gap-3')}>
            <SideMenu
              open={t('shell.menu')}
              close={t('shell.closeMenu')}
              label={t('shell.main')}
              groups={[
                {
                  title: t('shell.mySpace'),
                  items: [{ ...home, label: t('shell.myHome') }, ...spaces.slice(0, 2)],
                },
                {
                  title: t('shell.account'),
                  items: [
                    {
                      href: '/notifications',
                      label: t('shell.notifications'),
                      icon: 'bell',
                    },
                    {
                      href: '/settings',
                      label: t('shell.settings'),
                      also: ['/change-password'],
                      icon: 'settings',
                    },
                    ...spaces.slice(2),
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
                  <p className="text-xs text-mist">
                    {t(`memberType.${person.memberType ?? 'AFFILIATE'}`)}
                  </p>
                </div>
              </div>
            </SideMenu>
            <Link href="/home" aria-label={t('shell.start')} className="rounded-lg py-2">
              <Logo on="white" className="text-[22px] sm:text-2xl" />
            </Link>
            <div className="mx-auto hidden h-full lg:block">
              <MainNav items={main} label={t('shell.main')} look="member" />
            </div>
            <div className="ms-auto flex items-center gap-2 lg:ms-0">
              <RoundLink href="/notifications" icon="bell" label={bell} dot={unread > 0} />
              <RoundLink href="/settings" icon="settings" label={t('shell.settings')} />
              <LogOut className={buttonClass('outline', 'md', 'ms-2 min-w-26 max-lg:hidden')}>
                {t('shell.logout')}
              </LogOut>
            </div>
          </div>
        </header>
      }
    >
      <Texts area="member">{children}</Texts>
    </Frame>
  );
}
