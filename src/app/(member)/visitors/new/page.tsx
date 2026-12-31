import { getTranslations } from 'next-intl/server';
import { InviteForm } from '@/components/visitors/invite-form';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';
import { addDays, visitDays } from '@/shared';

export const generateMetadata = titled('invite.title');

export default async function InvitePage() {
  const actor = await requireRole('MEMBER');
  const [t, { firstDay, memberUntil }] = await Promise.all([
    getTranslations(),
    services().visitors.list(actor),
  ]);
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('invite.yours'), href: '/visitors' },
        ]}
        title={t('invite.title')}
        subtitle={t('services.visitor.text')}
      />
      {memberUntil ? (
        <InviteForm
          days={Array.from({ length: visitDays }, (_, index) => addDays(firstDay, index))}
          memberUntil={memberUntil}
        />
      ) : (
        <Card>
          <Empty icon="lock" title={t('invite.inactive')}>
            <ButtonLink href="/membership/renew">{t('invite.renew')}</ButtonLink>
          </Empty>
        </Card>
      )}
    </>
  );
}
