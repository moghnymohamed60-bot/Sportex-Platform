import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { PassCard } from '@/components/visitors/pass-card';
import { ShareLink } from '@/components/visitors/share';
import { ActionButton } from '@/components/ui/action';
import { Card, PageHead } from '@/components/ui/parts';
import { PrintButton } from '@/components/ui/print-button';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('pass.title');

export default async function PassPage({ params }: PageProps<'/visitors/[id]/pass'>) {
  const actor = await requireRole('MEMBER');
  const visit = await orNotFound(services().visitors.get(actor, (await params).id));
  // The request page says why there is no pass.
  if (!visit.pass) redirect(`/visitors/${visit.id}`);
  const t = await getTranslations();
  const { code, shareUrl } = visit.pass;
  return (
    <>
      <PageHead
        trail={[
          { label: t('invite.yours'), href: '/visitors' },
          { label: visit.name, href: `/visitors/${visit.id}` },
        ]}
        title={t('pass.title')}
        subtitle={t('pass.valid', { date: f.longDay(visit.visitDate) })}
      />
      <PassCard {...visit} code={code} invitedBy={visit.invitedBy.fullName} />
      <div className="mx-auto mt-5 max-w-[520px] space-y-5 print:hidden">
        <div className="flex flex-wrap justify-center gap-3">
          <PrintButton size="lg">{t('common.print')}</PrintButton>
          <ActionButton
            path={`visitors/${visit.id}/cancel`}
            then={`/visitors/${visit.id}`}
            variant="danger-outline"
            size="lg"
            done={t('visit.cancelled')}
            confirm={{
              title: t('visit.sheet'),
              text: t('visit.sheetText', { name: visit.name }),
              yes: t('visit.cancel'),
              no: t('visit.keep'),
            }}
          >
            {t('visit.cancel')}
          </ActionButton>
        </div>
        <Card title={t('pass.share')} note={t('pass.shareText')}>
          <ShareLink
            url={shareUrl}
            message={t('pass.message', { date: f.longDay(visit.visitDate), url: shareUrl })}
          />
        </Card>
      </div>
    </>
  );
}
