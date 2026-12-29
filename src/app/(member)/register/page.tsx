import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Photo } from '@/components/photo';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty, PageHead, Section } from '@/components/ui/parts';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('register.title');

export default async function SportsPage() {
  const actor = await requireRole('MEMBER');
  const [t, { sports, waiting }] = await Promise.all([
    getTranslations(),
    services().sports.list(actor),
  ]);
  const groups = [
    ['team', sports.filter((sport) => sport.category === 'TEAM')],
    ['individual', sports.filter((sport) => sport.category === 'INDIVIDUAL')],
  ] as const;
  return (
    <>
      <PageHead
        trail={[{ label: t('services.title'), href: '/services' }]}
        title={t('services.cards.join')}
        subtitle={t('register.byAge')}
      />
      {waiting.length > 0 && (
        <Card title={t('register.requests')} className="mb-6">
          <ul className="divide-y divide-border">
            {waiting.map((request) => (
              <li key={request.id}>
                <Link
                  href={`/register/status/${request.id}`}
                  className="flex min-h-14 items-center gap-3 py-2 hover:text-ink"
                >
                  <span className="grow">
                    <span className="block font-semibold">
                      {request.sport.name}, {request.team.name}
                    </span>
                    <span className="block text-xs text-steel">{request.member.fullName}</span>
                  </span>
                  <Chip tone="amber">{t('register.waiting')}</Chip>
                  <Icon name="chevron" className="size-5 text-steel" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!sports.length && (
        <Card>
          <Empty icon="trophy" title={t('register.empty')} text={t('register.emptyText')} />
        </Card>
      )}
      {groups.map(
        ([key, list], group) =>
          list.length > 0 && (
            <Section
              key={key}
              title={t(`register.${key}`)}
              aside={
                <span className="text-sm text-slate">
                  {t('register.count', { count: list.length })}
                </span>
              }
            >
              <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {list.map((sport, index) => (
                  <li key={sport.id}>
                    <Link
                      href={
                        sport.hasTeams || !sport.programmeId
                          ? `/register/${sport.id}`
                          : `/register/team/${sport.programmeId}`
                      }
                      className="block h-full overflow-hidden rounded-card border border-border bg-white shadow-card hover:border-blue"
                    >
                      <Photo
                        id={sport.imageId}
                        decorative
                        loading={group === 0 && index < 4 ? 'eager' : 'lazy'}
                        sizes="(min-width: 1024px) 262px, (min-width: 768px) 33vw, 50vw"
                        className="aspect-4/3 w-full"
                      />
                      <span className="block p-4">
                        <span className="block font-bold">{sport.name}</span>
                        <span className="block text-xs text-steel">
                          {sport.playsIn
                            ? t('register.playsIn', { team: sport.playsIn })
                            : t(sport.hasTeams ? 'register.teamText' : 'register.training')}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          ),
      )}
    </>
  );
}
