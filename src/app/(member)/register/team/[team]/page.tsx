import { getTranslations } from 'next-intl/server';
import { JoinForm } from '@/components/member/join-form';
import { ButtonLink } from '@/components/ui/button';
import { Card, PageHead } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('register.confirm');

export default async function JoinPage({ params }: PageProps<'/register/team/[team]'>) {
  const actor = await requireRole('MEMBER');
  const options = await orNotFound(services().sports.joinOptions(actor, (await params).team));
  const { sport, team } = options;
  const t = await getTranslations();
  const back = team.kind === 'PROGRAMME' ? '/register' : `/register/${sport.id}`;
  return (
    <>
      <PageHead
        trail={[
          { label: t('register.title'), href: '/register' },
          ...(back === '/register' ? [] : [{ label: sport.name, href: back }]),
        ]}
        title={t('register.confirm')}
      >
        <ButtonLink href={back} variant="outline">
          ‹ {t('common.back')}
        </ButtonLink>
      </PageHead>
      <Card
        title={`${sport.name} ${team.name}`}
        className="mx-auto max-w-2xl border-t-8 border-t-lime"
      >
        <JoinForm {...options} />
      </Card>
    </>
  );
}
