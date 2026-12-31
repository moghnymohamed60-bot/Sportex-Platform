import { getTranslations } from 'next-intl/server';
import { StaffArea } from '@/components/shell/staff';

export default async function GateLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('staff.gate');
  return (
    <StaffArea role="GATE" items={[{ href: '/gate', label: t('title'), icon: 'qr', exact: true }]}>
      {children}
    </StaffArea>
  );
}
