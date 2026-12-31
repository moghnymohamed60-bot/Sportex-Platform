import { getTranslations } from 'next-intl/server';
import { RenewForm } from '@/components/membership/renew-form';
import { Card, Empty, PageHead } from '@/components/ui/parts';
import { one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('renew.title');

export default async function RenewPage({ searchParams }: PageProps<'/membership/renew'>) {
  const actor = await requireRole('MEMBER');
  const [t, { people }, query] = await Promise.all([
    getTranslations(),
    services().membership.options(actor),
    searchParams,
  ]);
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('membership.title'), href: '/membership' },
        ]}
        title={t('renew.title')}
        subtitle={t('renew.subtitle')}
      />
      {people.some((person) => person.plans.length && !person.renewedUntil) ? (
        <RenewForm people={people} chosen={one(query.items)} />
      ) : (
        <Card>
          <Empty icon="card" title={t('renew.none')} />
        </Card>
      )}
    </>
  );
}
