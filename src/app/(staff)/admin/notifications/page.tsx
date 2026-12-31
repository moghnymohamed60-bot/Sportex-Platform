import { getTranslations } from 'next-intl/server';
import { NoticePage } from '@/components/notice-page';
import { idOf, titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('notifications.title');

export default async function NotificationsPage({
  searchParams,
}: PageProps<'/admin/notifications'>) {
  const actor = await requireRole('ADMIN');
  const t = await getTranslations('roles');
  return (
    <NoticePage
      actor={actor}
      base="/admin/notifications"
      home={{ label: t('ADMIN'), href: '/admin' }}
      cursor={idOf((await searchParams).after)}
    />
  );
}
