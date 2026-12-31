import { getTranslations } from 'next-intl/server';
import { NoticePage } from '@/components/notice-page';
import { idOf, titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('notifications.title');

export default async function NotificationsPage({
  searchParams,
}: PageProps<'/coach/notifications'>) {
  const actor = await requireRole('COACH');
  const t = await getTranslations('roles');
  return (
    <NoticePage
      actor={actor}
      base="/coach/notifications"
      home={{ label: t('COACH'), href: '/coach' }}
      cursor={idOf((await searchParams).after)}
    />
  );
}
