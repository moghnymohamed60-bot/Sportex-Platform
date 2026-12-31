import { getTranslations } from 'next-intl/server';
import { StaffArea } from '@/components/shell/staff';

export default async function DoctorLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('doctor.nav');
  return (
    <StaffArea
      role="DOCTOR"
      items={[
        { href: '/doctor', label: t('home'), icon: 'home', exact: true },
        { href: '/doctor/inbox', label: t('inbox'), icon: 'bell' },
        { href: '/doctor/cases', label: t('cases'), icon: 'pulse' },
        { href: '/doctor/advice', label: t('advice'), icon: 'file' },
        { href: '/doctor/reports', label: t('reports'), icon: 'chart' },
      ]}
    >
      {children}
    </StaffArea>
  );
}
