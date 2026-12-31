import { getTranslations } from 'next-intl/server';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Avatar, Card, Chip, PageHead } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('family.title');

export default async function FamilyPage() {
  const actor = await requireRole('MEMBER');
  const [t, { people }] = await Promise.all([getTranslations(), services().family.list(actor)]);
  return (
    <>
      <PageHead
        trail={[{ label: t('services.title'), href: '/services' }]}
        title={t('family.title')}
        subtitle={t('family.count', { count: people.length })}
      >
        <ButtonLink href="/membership/renew" variant="outline">
          {t('family.renew')}
        </ButtonLink>
      </PageHead>
      <ul className="grid gap-4 md:grid-cols-2">
        {people.map((person) => (
          <li key={person.id}>
            <Card className="flex h-full flex-col gap-4">
              <div className="flex items-start gap-4">
                <Avatar
                  name={person.fullName}
                  tone={person.relation ? 'tint' : 'blue'}
                  className="size-14"
                />
                <div className="min-w-0 grow">
                  <h2 className="text-lg leading-snug font-bold">{person.fullName}</h2>
                  <p className="text-sm text-ink">
                    {f.dots(
                      person.relation ? t(`relation.${person.relation}`) : t('family.you'),
                      t('family.id', { memberNo: person.memberNo }),
                    )}
                  </p>
                  <p className="text-sm text-steel">
                    {f.dots(
                      t('family.born', { date: f.date(person.birthDate) }),
                      t(`memberType.${person.type}`),
                    )}
                  </p>
                </div>
                <Chip tone={person.active ? 'lime' : 'red'}>
                  {t(person.active ? 'membership.active' : 'membership.none')}
                </Chip>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border pt-4">
                {person.relation ? (
                  <>
                    <ButtonLink
                      href={`/family/${person.id}`}
                      variant="soft"
                      aria-label={t('family.recordOf', { name: person.fullName })}
                    >
                      {t('family.record')}
                    </ButtonLink>
                    <ActionButton
                      method="DELETE"
                      path={`family/${person.id}`}
                      variant="danger-outline"
                      aria-label={t('family.deleteOf', { name: person.fullName })}
                      done={t('family.removed', { name: person.fullName })}
                      confirm={{
                        title: t('family.removeTitle', { name: person.fullName }),
                        text: t('family.removeText', {
                          name: person.fullName,
                          memberNo: person.memberNo,
                        }),
                        yes: t('family.remove'),
                        no: t('family.cancel'),
                      }}
                    >
                      {t('family.delete')}
                    </ActionButton>
                  </>
                ) : (
                  <>
                    <span className="grow text-sm font-semibold">{t('family.yourAccount')}</span>
                    <ButtonLink href="/dashboard" variant="soft">
                      {t('family.dashboard')}
                    </ButtonLink>
                  </>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <ButtonLink href="/family/add" size="lg" className="mt-5 w-full">
        {t('family.add')}
      </ButtonLink>
    </>
  );
}
