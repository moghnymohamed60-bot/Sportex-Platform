import { getTranslations } from 'next-intl/server';
import { ChangePassword } from '@/components/change-password';
import { Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('changePassword.title');

export default async function ChangePasswordPage() {
  await requireRole('MEMBER');
  const t = await getTranslations();
  return (
    <>
      <PageHead
        trail={[{ label: t('settings.title'), href: '/settings' }]}
        title={t('changePassword.title')}
        subtitle={t('changePassword.subtitle')}
      />
      <Card className="mx-auto max-w-xl">
        <ChangePassword back="/settings" />
      </Card>
    </>
  );
}
