import { getTranslations } from 'next-intl/server';
import { SessionCard } from '@/components/member/session';
import { ButtonLink } from '@/components/ui/button';
import { Avatar, Card, Chip, Empty, Meter, PageHead, Section } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';

export const generateMetadata = titled('family.recordTitle');

export default async function FamilyRecordPage({ params }: PageProps<'/family/[id]'>) {
  const actor = await requireRole('MEMBER');
  const person = await orNotFound(services().family.record(actor, (await params).id));
  const t = await getTranslations();
  const { attended, total } = person.attendance;
  const rate = total ? Math.round((attended / total) * 100) : 0;
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('family.title'), href: '/family' },
        ]}
        title={t('family.recordTitle')}
        here={person.fullName}
        subtitle={t('family.viewOnly')}
      >
        <ButtonLink href="/family" variant="outline">
          ‹ {t('family.back')}
        </ButtonLink>
      </PageHead>
      <Card className="flex flex-wrap items-center gap-4">
        <Avatar name={person.fullName} className="size-16 text-lg" />
        <div className="min-w-0 grow">
          <h2 className="text-xl font-bold">{person.fullName}</h2>
          <p className="text-sm text-steel">
            {f.dots(
              person.relation && t(`relation.${person.relation}`),
              t('family.id', { memberNo: person.memberNo }),
              t('family.born', { date: f.date(person.birthDate) }),
              t(`memberType.${person.type}`),
            )}
          </p>
        </div>
        <Chip tone={person.active ? 'lime' : 'red'}>
          {t(person.active ? 'membership.active' : 'membership.none')}
        </Chip>
      </Card>
      <Card title={t('family.attendance')} className="mt-5">
        {total ? (
          <>
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <p className="text-sm text-steel">{t('family.attended', { attended, total })}</p>
              <p className="text-2xl font-bold text-ink">{rate}%</p>
            </div>
            <Meter value={rate} label={t('family.attendance')} />
          </>
        ) : (
          <p className="text-sm text-steel">{t('family.noAttendance')}</p>
        )}
      </Card>
      <Section
        title={t('family.training')}
        aside={
          <span className="text-sm text-steel">
            {person.teams.map((team) => team.name).join(', ')}
          </span>
        }
      >
        {person.upNext.length ? (
          <ul className="space-y-3">
            {person.upNext.map((session) => (
              <li key={session.id}>
                <p className="mb-1 text-sm font-semibold">
                  {f.fullDay(f.clubDay(session.startsAt))}
                </p>
                <SessionCard session={session} />
              </li>
            ))}
          </ul>
        ) : (
          <Card>
            <Empty
              icon="calendar"
              title={t(person.teams.length ? 'family.noSessions' : 'family.noTraining')}
            />
          </Card>
        )}
      </Section>
    </>
  );
}
