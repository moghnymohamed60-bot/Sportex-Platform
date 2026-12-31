import { getTranslations } from 'next-intl/server';
import { StaffArea } from '@/components/shell/staff';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('admin.nav');
  return (
    <StaffArea
      role="ADMIN"
      items={[
        { href: '/admin', label: t('overview'), icon: 'home', exact: true },
        { href: '/admin/players', label: t('players'), icon: 'users' },
        { href: '/admin/sessions', label: t('sessions'), icon: 'calendar' },
        { href: '/admin/reports', label: t('reports'), icon: 'chart' },
        { href: '/admin/equipment', label: t('equipment'), icon: 'ball' },
        { href: '/admin/facilities', label: t('facilities'), icon: 'court' },
        { href: '/admin/news', label: t('news'), icon: 'news' },
        { href: '/admin/trips', label: t('trips'), icon: 'bus' },
        { href: '/admin/visitors', label: t('visitors'), icon: 'qr' },
        { href: '/admin/memberships', label: t('memberships'), icon: 'card' },
      ]}
    >
      {children}
    </StaffArea>
  );
}
