import { getTranslations } from 'next-intl/server';
import { DeleteAccount } from '@/components/member/with-password';
import { Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('deleteAccount.confirm');

export default async function DeleteAccountPage() {
  await requireRole('MEMBER');
  const t = await getTranslations();
  return (
    <>
      <PageHead
        trail={[{ label: t('profile.title'), href: '/profile' }]}
        title={t('deleteAccount.title')}
        here={t('deleteAccount.confirm')}
      />
      <Card>
        <p className="max-w-prose whitespace-pre-line">{t('deleteAccount.text')}</p>
        <DeleteAccount />
      </Card>
    </>
  );
}
