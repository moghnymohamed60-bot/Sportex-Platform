import { getTranslations } from 'next-intl/server';
import { GateCheck } from '@/components/admin/gate-check';
import { PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('staff.gate.title');

export default async function AdminScanPage() {
  await requireRole('ADMIN');
  const t = await getTranslations('staff');
  return (
    <>
      <PageHead
        trail={[
          { label: t('admin.trail'), href: '/admin' },
          { label: t('visitors.title'), href: '/admin/visitors' },
        ]}
        title={t('gate.title')}
        subtitle={t('gate.subtitle')}
      />
      <GateCheck />
    </>
  );
}
