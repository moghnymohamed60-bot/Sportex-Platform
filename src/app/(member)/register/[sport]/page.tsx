import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Photo } from '@/components/photo';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, PageHead, Section } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { orNotFound, requireRole } from '@/server/page';
import { outsideAgeGroup, type SportTeam } from '@/shared';

export const generateMetadata = titled('register.title');

export default async function TeamsPage({ params }: PageProps<'/register/[sport]'>) {
  const actor = await requireRole('MEMBER');
  const { sport, teams, birthYear } = await orNotFound(
    services().sports.teams(actor, (await params).sport),
  );
  const t = await getTranslations();
  const born = ({ bornFrom, bornTo }: SportTeam) =>
    bornFrom === null || bornTo === null
      ? t('register.anyAge')
      : bornFrom === bornTo
        ? t('register.bornIn', { year: String(bornFrom) })
        : t('register.bornBetween', { from: String(bornFrom), to: String(bornTo) });
  const groups = (
    [
      ['academies', 'ACADEMY'],
      ['ageTeams', 'TEAM'],
      ['programmes', 'PROGRAMME'],
    ] as const
  ).map(([key, kind]) => [key, teams.filter((team) => team.kind === kind)] as const);
  return (
    <>
      <PageHead
        trail={[
          { label: t('services.title'), href: '/services' },
          { label: t('register.title'), href: '/register' },
        ]}
        title={t('register.teams', { sport: sport.name })}
        here={sport.name}
        subtitle={t('register.ages', { from: 6, to: 21 })}
      >
        <ButtonLink href="/register" variant="outline">
          ‹ {t('register.allSports')}
        </ButtonLink>
      </PageHead>
      <Photo
        id={sport.imageId}
        loading="eager"
        sizes="(min-width: 1148px) 1100px, 100vw"
        className="mb-6 h-40 w-full rounded-card sm:h-56 lg:h-72"
      />
      {!teams.length && (
        <Card>
          <Empty icon="users" title={t('register.noTeams')} text={t('register.noTeamsText')} />
        </Card>
      )}
      {groups.map(
        ([key, list]) =>
          list.length > 0 && (
            <Section key={key} title={t(`register.${key}`)}>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {list.map((team) => {
                  const own =
                    team.bornFrom !== null && !outsideAgeGroup(team, `${birthYear}-06-15`);
                  return (
                    <li key={team.id}>
                      <Link
                        href={`/register/team/${team.id}`}
                        className={cx(
                          'flex h-full min-h-24 flex-col items-center justify-center gap-1 rounded-card border p-3 text-center shadow-card hover:border-blue',
                          own ? 'border-2 border-blue bg-tint' : 'border-border bg-white',
                        )}
                      >
                        <span className="text-lg font-bold">{team.name}</span>
                        <span className="text-xs text-steel">{born(team)}</span>
                        {own && <Chip tone="lime">{t('register.yourAge')}</Chip>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          ),
      )}
    </>
  );
}
