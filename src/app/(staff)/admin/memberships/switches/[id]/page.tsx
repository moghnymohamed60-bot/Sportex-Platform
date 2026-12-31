import { getTranslations } from 'next-intl/server';
import { Papers } from '@/components/admin/papers';
import { Card, Facts, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('staff.memberships.switches');

export default async function SwitchReviewPage({
  params,
}: PageProps<'/admin/memberships/switches/[id]'>) {
  const actor = await requireRole('ADMIN');
  const { id } = await params;
  const [all, t, request] = await Promise.all([
    getTranslations(),
    getTranslations('staff.switches'),
    orNotFound(services().switches.reviewDetail(actor, id)),
  ]);
  const { member } = request;
  return (
    <>
      <PageHead
        trail={[
          { label: all('staff.admin.trail'), href: '/admin' },
          {
            label: all('staff.memberships.switches'),
            href: '/admin/memberships?tab=switches',
          },
        ]}
        here={request.reference}
        title={t('reviewOf', { name: member.fullName })}
        subtitle={t('subtitle')}
      />
      <Card className="mb-5">
        <Facts
          columns={3}
          items={[
            [t('member'), f.dots(member.fullName, member.memberNo)],
            [t('birthDate'), f.date(member.birthDate)],
            [t('age'), member.age],
            [
              t('current'),
              all(`memberType.${request.status === 'APPROVED' ? 'MAIN' : 'AFFILIATE'}`),
            ],
            [t('requested'), all('memberType.MAIN')],
            [t('submitted'), f.moment(request.submittedAt)],
          ]}
        />
      </Card>
      <Papers request={request} />
    </>
  );
}
