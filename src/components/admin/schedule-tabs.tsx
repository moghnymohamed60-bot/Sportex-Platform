import { useTranslations } from 'next-intl';
import { Tabs } from '@/components/ui/parts';

export function ScheduleTabs({ current }: { current: 'week' | 'season' }) {
  const t = useTranslations('admin.sessions');
  return (
    <Tabs
      label={t('views')}
      current={current}
      items={[
        { key: 'week', label: t('week'), href: '/admin/sessions' },
        { key: 'season', label: t('season'), href: '/admin/sessions/season' },
      ]}
    />
  );
}
