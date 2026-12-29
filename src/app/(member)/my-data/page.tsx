import { getTranslations } from 'next-intl/server';
import { DownloadData } from '@/components/member/with-password';
import { Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('myData.title');

export default async function MyDataPage() {
  await requireRole('MEMBER');
  const t = await getTranslations();
  return (
    <>
      <PageHead
        trail={[{ label: t('settings.title'), href: '/settings' }]}
        title={t('myData.title')}
        subtitle={t('myData.subtitle')}
      />
      <Card>
        <p className="max-w-prose text-steel">{t('myData.text')}</p>
        <DownloadData />
      </Card>
    </>
  );
}
