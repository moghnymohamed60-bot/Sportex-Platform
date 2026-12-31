import { getTranslations } from 'next-intl/server';
import { AddFamily } from '@/components/family/add-family';
import { Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('family.addTitle');

export default async function AddFamilyPage() {
  await requireRole('MEMBER');
  const t = await getTranslations();
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('family.title'), href: '/family' },
        ]}
        title={t('family.addTitle')}
        subtitle={t('family.addSubtitle')}
      />
      <Card className="mx-auto max-w-[540px] border-t-8 border-t-lime">
        <AddFamily />
      </Card>
    </>
  );
}
