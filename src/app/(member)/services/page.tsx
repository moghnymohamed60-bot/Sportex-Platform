import { getTranslations } from 'next-intl/server';
import { LinkCard, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('services.title');

export default async function ServicesPage() {
  const actor = await requireRole('MEMBER');
  const [t, data] = await Promise.all([getTranslations(), services().home.services(actor)]);
  const cards = [
    { key: 'join', href: '/register', icon: 'trophy', text: t('services.join.text') },
    {
      key: 'book',
      href: '/book',
      icon: 'court',
      text: data.courtSports.join(', ') || t('services.book.none'),
    },
    {
      key: 'renew',
      href: '/membership/renew',
      icon: 'refresh',
      text: data.membershipEndsOn
        ? t('services.renew.until', { date: f.date(data.membershipEndsOn) })
        : t('services.renew.none'),
    },
    { key: 'schedule', href: '/schedule', icon: 'calendar', text: t('services.schedule.text') },
    { key: 'visitor', href: '/visitors', icon: 'qr', text: t('services.visitor.text') },
    {
      key: 'family',
      href: '/family',
      icon: 'users',
      text: data.family.map(f.firstName).join(', ') || t('services.family.none'),
    },
    {
      key: 'news',
      href: '/news',
      icon: 'news',
      text: data.newStories
        ? t('services.news.count', { count: data.newStories })
        : t('services.news.none'),
    },
    { key: 'recovery', href: '/recovery', icon: 'pulse', text: t('services.recovery.text') },
    { key: 'dashboard', href: '/dashboard', icon: 'chart', text: t('services.dashboard.text') },
    {
      key: 'trip',
      href: '/trips',
      icon: 'bus',
      text: t('services.trip.text', { count: data.tripsThisMonth, month: f.month(data.now) }),
    },
  ] as const;
  return (
    <>
      <PageHead title={t('services.title')} subtitle={t('services.question')} />
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map(({ key, ...card }) => (
          <LinkCard key={key} {...card} title={t(`services.cards.${key}`)} />
        ))}
      </div>
    </>
  );
}
