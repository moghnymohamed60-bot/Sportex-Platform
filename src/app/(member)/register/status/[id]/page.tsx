import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Notice, PageHead, type Tone } from '@/components/ui/parts';
import { one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import type { Registration } from '@/shared';

export const generateMetadata = titled('register.statusTitle');

const tones: Record<Registration['status'], Tone> = {
  PENDING: 'amber',
  APPROVED: 'lime',
  REJECTED: 'red',
  CANCELLED: 'grey',
};

export default async function StatusPage({
  params,
  searchParams,
}: PageProps<'/register/status/[id]'>) {
  const actor = await requireRole('MEMBER');
  const request = await orNotFound(services().sports.get(actor, (await params).id));
  const sent = one((await searchParams).sent) && request.status === 'PENDING';
  const t = await getTranslations('register');
  const { status, member, sport, team, note } = request;
  return (
    <>
      <PageHead
        trail={[{ label: t('title'), href: '/register' }]}
        title={t(sent ? 'sentTitle' : 'statusTitle')}
        subtitle={sent ? t('sentText') : undefined}
      />
      <Card>
        <Chip tone={tones[status]}>{t(`${status}.label`)}</Chip>
        <h2 className="mt-3 text-2xl font-bold">{t(`${status}.title`)}</h2>
        <p className="mt-1 font-semibold">
          {sport.name} {team.name}
        </p>
        <p>{t('person', { name: member.fullName, memberNo: member.memberNo })}</p>
        <p className="mt-3 text-steel">{t(`${status}.text`)}</p>
        {status === 'PENDING' && (
          <ol className="mt-5 space-y-3 rounded-xl border border-border bg-bg p-5 text-sm">
            {(['1', '2', '3'] as const).map((step) => (
              <li key={step}>{t(`steps.${step}`)}</li>
            ))}
          </ol>
        )}
        {note && (
          <div className="mt-5">
            <Notice tone={status === 'REJECTED' ? 'red' : 'blue'}>
              <p className="font-bold">{t('reason')}</p>
              <p>{note}</p>
            </Notice>
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/services">{t('toServices')}</ButtonLink>
          <ButtonLink href="/notifications" variant="outline">
            {t('notifications')}
          </ButtonLink>
          {(status === 'REJECTED' || status === 'CANCELLED') && (
            <ButtonLink href={`/register/${sport.id}`} variant="outline">
              {t('again')}
            </ButtonLink>
          )}
        </div>
      </Card>
    </>
  );
}
