import { getTranslations } from 'next-intl/server';
import { ResultForm } from '@/components/coach/result-form';
import { PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('coach.record.heading');

export default async function RecordResultPage({ params }: PageProps<'/coach/results/[id]'>) {
  const actor = await requireRole('COACH');
  const { id } = await params;
  const [t, data] = await Promise.all([
    getTranslations(),
    orNotFound(services().results.match(actor, id)),
  ]);
  const versus = t('session.versus', { opponent: data.match.opponent });
  return (
    <>
      <PageHead
        trail={[
          { label: t('coach.role'), href: '/coach' },
          { label: t('coach.nav.results'), href: `/coach/results?team=${data.team.id}` },
        ]}
        here={versus}
        title={t('coach.record.heading')}
        subtitle={f.dots(data.team.name, versus, f.fullDay(data.match.startsAt))}
      />
      <ResultForm {...data} />
    </>
  );
}
