import { getTranslations } from 'next-intl/server';
import { CaseTable } from '@/components/doctor/parts';
import { ButtonLink } from '@/components/ui/button';
import { Card, Empty, PageHead, Tabs } from '@/components/ui/parts';
import { idOf, one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('doctor.cases.title');

export default async function CasesPage({ searchParams }: PageProps<'/doctor/cases'>) {
  const actor = await requireRole('DOCTOR');
  const query = await searchParams;
  const state = one(query.state) === 'closed' ? 'CLOSED' : 'OPEN';
  const [t, { items, next }] = await Promise.all([
    getTranslations(),
    services().doctor.cases(actor, { state, cursor: idOf(query.after), limit: 20 }),
  ]);
  const closed = state === 'CLOSED';
  const base = closed ? '/doctor/cases?state=closed' : '/doctor/cases';
  return (
    <>
      <PageHead
        trail={[{ label: t('staff.desk.trail'), href: '/doctor' }]}
        title={t('doctor.cases.title')}
        subtitle={t('doctor.cases.subtitle')}
      />
      <Tabs
        label={t('staff.inbox.switch')}
        current={state}
        items={[
          { key: 'OPEN', label: t('staff.inbox.open'), href: '/doctor/cases' },
          { key: 'CLOSED', label: t('staff.inbox.closed'), href: '/doctor/cases?state=closed' },
        ]}
      />
      <Card>
        {items.length ? (
          <CaseTable label={t('doctor.cases.title')} items={items} />
        ) : (
          <Empty
            icon="pulse"
            title={t(closed ? 'staff.inbox.noClosed' : 'doctor.cases.none')}
            text={t(closed ? 'doctor.cases.noneClosedText' : 'staff.desk.nothingText')}
          />
        )}
        {next && (
          <div className="mt-5 text-center">
            <ButtonLink variant="outline" href={`${base}${closed ? '&' : '?'}after=${next}`}>
              {t('common.more')}
            </ButtonLink>
          </div>
        )}
      </Card>
    </>
  );
}
