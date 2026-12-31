import { getTranslations } from 'next-intl/server';
import { StaffArea } from '@/components/shell/staff';

export default async function CoachLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('coach.nav');
  return (
    <StaffArea
      role="COACH"
      items={[
        { href: '/coach', label: t('home'), icon: 'home', exact: true },
        { href: '/coach/squad', label: t('squad'), icon: 'chart' },
        { href: '/coach/standings', label: t('standings'), icon: 'trophy' },
        { href: '/coach/players', label: t('players'), icon: 'users' },
        { href: '/coach/plan', label: t('plan'), icon: 'calendar' },
        { href: '/coach/attendance', label: t('attendance'), icon: 'check' },
        { href: '/coach/equipment', label: t('equipment'), icon: 'ball' },
        { href: '/coach/injury', label: t('injury'), icon: 'alert' },
        { href: '/coach/results', label: t('results'), icon: 'clipboard' },
      ]}
    >
      {children}
    </StaffArea>
  );
}
