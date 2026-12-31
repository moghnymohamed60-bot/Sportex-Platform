import { getTranslations } from 'next-intl/server';
import { Entries } from '@/components/admin/entries';
import { GateCheck } from '@/components/admin/gate-check';
import { PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('staff.gate.title');

export default async function GatePage() {
  const actor = await requireRole('GATE');
  const [t, { items }] = await Promise.all([
    getTranslations('staff.gate'),
    services().visitors.entries(actor),
  ]);
  return (
    <>
      <PageHead title={t('title')} subtitle={t('subtitle')} />
      <div className="space-y-5">
        <GateCheck />
        <Entries items={items} />
      </div>
    </>
  );
}
