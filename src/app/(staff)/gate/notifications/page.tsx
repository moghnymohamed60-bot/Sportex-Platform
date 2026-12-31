import { getTranslations } from 'next-intl/server';
import { NoticePage } from '@/components/notice-page';
import { idOf, titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('notifications.title');

export default async function NotificationsPage({
  searchParams,
}: PageProps<'/gate/notifications'>) {
  const actor = await requireRole('GATE');
  const t = await getTranslations('roles');
  return (
    <NoticePage
      actor={actor}
      base="/gate/notifications"
      home={{ label: t('GATE'), href: '/gate' }}
      cursor={idOf((await searchParams).after)}
    />
  );
}
