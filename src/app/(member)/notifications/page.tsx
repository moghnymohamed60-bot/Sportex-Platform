import { getTranslations } from 'next-intl/server';
import { NoticePage } from '@/components/notice-page';
import { idOf, titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('notifications.title');

export default async function NotificationsPage({ searchParams }: PageProps<'/notifications'>) {
  const actor = await requireRole('MEMBER');
  const t = await getTranslations('shell');
  return (
    <NoticePage
      actor={actor}
      base="/notifications"
      home={{ label: t('home'), href: '/home' }}
      cursor={idOf((await searchParams).after)}
    />
  );
}
