import { getTranslations } from 'next-intl/server';
import { NoticePage } from '@/components/notice-page';
import { idOf, titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('notifications.title');

export default async function NotificationsPage({
  searchParams,
}: PageProps<'/doctor/notifications'>) {
  const actor = await requireRole('DOCTOR');
  const t = await getTranslations('roles');
  return (
    <NoticePage
      actor={actor}
      base="/doctor/notifications"
      home={{ label: t('DOCTOR'), href: '/doctor' }}
      cursor={idOf((await searchParams).after)}
    />
  );
}
