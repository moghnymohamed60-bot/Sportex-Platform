import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { LogOut } from '@/components/ui/action';
import { buttonClass, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icon-names';
import { Avatar, Card, Facts, LinkCard, PageHead, Section } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('profile.title');

export default async function ProfilePage() {
  const actor = await requireRole('MEMBER');
  const [t, profile] = await Promise.all([getTranslations(), services().account.profile(actor)]);
  const row = (href: string, icon: IconName, label: string, look: string) => (
    <Link
      href={href}
      className={cx(
        'flex min-h-14 items-center gap-3 rounded-xl border px-5 py-3 font-semibold',
        look,
      )}
    >
      <Icon name={icon} />
      <span className="grow">{label}</span>
      <Icon name="chevron" />
    </Link>
  );
  return (
    <>
      <PageHead title={t('profile.title')} />
      <Card>
        <div className="flex flex-col items-start gap-6 md:flex-row md:items-center">
          <Avatar
            name={profile.fullName}
            photo={profile.photoUrl}
            tone="navy"
            className="size-24 border-4 border-lime text-3xl"
          />
          <div className="grow">
            <h2 className="text-2xl font-bold">{profile.fullName}</h2>
            <p className="text-steel">
              {f.dots(
                t(`memberType.${profile.type}`),
                profile.teams.map((team) => team.name).join(', '),
              )}
            </p>
            <div className="mt-3 max-w-md">
              <Facts
                columns={2}
                items={[
                  [t('profile.memberId'), profile.memberNo],
                  [
                    t('profile.born'),
                    t('profile.bornValue', { date: f.date(profile.birthDate), age: profile.age }),
                  ],
                ]}
              />
            </div>
          </div>
          <ButtonLink href="/profile/photo" variant="outline">
            {t('profile.photo')}
          </ButtonLink>
        </div>
      </Card>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <LinkCard
          href="/membership"
          icon="card"
          title={t('membership.title')}
          text={t('profile.cardText')}
        />
        <LinkCard
          href="/dashboard"
          icon="chart"
          title={t('dashboard.title')}
          text={t('services.dashboard.text')}
        />
        <LinkCard
          href="/recovery"
          icon="pulse"
          title={t('recovery.title')}
          text={t('services.recovery.text')}
        />
      </div>
      <Section
        title={t('profile.family')}
        aside={
          <Link
            href="/family"
            className="inline-flex min-h-11 items-center text-sm font-bold text-ink hover:underline"
          >
            {t('profile.manageFamily')} ›
          </Link>
        }
      >
        {profile.family.length ? (
          <ul className="grid gap-4 md:grid-cols-3">
            {profile.family.map((person) => (
              <li key={person.id}>
                <Link
                  href={`/family/${person.id}`}
                  className="flex items-center gap-4 rounded-card border border-border bg-white p-4 shadow-card hover:border-blue"
                >
                  <Avatar name={person.fullName} tone="tint" className="size-12" />
                  <span>
                    <span className="block font-semibold">{person.fullName}</span>
                    <span className="block text-xs text-steel">
                      {f.dots(
                        t(`relation.${person.relation}`),
                        t('home.memberId', { id: person.memberNo }),
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Card>
            <p className="text-sm text-steel">{t('profile.noFamily')}</p>
          </Card>
        )}
      </Section>
      <Section title={t('profile.account')}>
        <div className="space-y-3">
          {row('/settings', 'settings', t('settings.title'), 'border-border bg-white')}
          {row('/privacy', 'shield', t('privacy.title'), 'border-border bg-white')}
          {row('/about', 'info', t('about.title'), 'border-border bg-white')}
          <LogOut className={buttonClass('soft', 'lg', 'w-full justify-start rounded-xl px-5')}>
            <Icon name="logout" />
            {t('profile.logout')}
          </LogOut>
          {row(
            '/delete-account',
            'trash',
            t('deleteAccount.confirm'),
            'border-red-tint bg-red-tint text-red',
          )}
        </div>
      </Section>
    </>
  );
}
