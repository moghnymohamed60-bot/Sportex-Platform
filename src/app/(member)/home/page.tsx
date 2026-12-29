import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Carousel } from '@/components/member/carousel';
import { SessionCard, sessionTitle } from '@/components/member/session';
import { Photo } from '@/components/photo';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card, Chip, Empty, LinkCard, Section } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { personOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('shell.home');

const big = [
  { key: 'book', href: '/book', icon: 'court', look: 'bg-blue hover:bg-ink' },
  { key: 'manage', href: '/membership', icon: 'card', look: 'bg-navy hover:bg-navy-soft' },
] as const;
const small = [
  { key: 'join', href: '/register', icon: 'trophy' },
  { key: 'visitor', href: '/visitors/new', icon: 'qr' },
  { key: 'plan', href: '/schedule', icon: 'calendar' },
] as const;

export default async function HomePage() {
  const actor = await requireRole('MEMBER');
  const [t, person, home] = await Promise.all([
    getTranslations(),
    personOf(actor.userId),
    services().home.home(actor),
  ]);
  const stories = home.stories.length ? home.stories : home.latest ? [home.latest] : [];
  const tomorrow = home.tomorrow
    .map((session) => `${sessionTitle(t, session)}, ${f.time(session.startsAt)}`)
    .join(t('home.then'));
  return (
    <>
      <h1 className="pt-3 pb-5 text-2xl font-bold sm:text-[32px]">
        {t('home.welcome', { name: f.firstName(person.fullName) })}
      </h1>

      <Section
        title={t('home.clubNews')}
        aside={
          <Link
            href="/news"
            className="inline-flex min-h-11 items-center text-sm font-bold text-ink hover:underline"
          >
            {t('home.allNews')} ›
          </Link>
        }
      >
        {stories.length ? (
          <Carousel label={t('home.clubNews')}>
            {stories.map((story, index) => (
              <article
                key={story.id}
                className="relative isolate flex min-h-80 flex-col justify-end overflow-hidden bg-blue sm:min-h-70 sm:justify-center"
              >
                <Photo
                  id={story.imageId}
                  sizes="(min-width: 1148px) 700px, 100vw"
                  loading={index === 0 ? 'eager' : 'lazy'}
                  decorative
                  className="absolute inset-x-0 top-0 -z-20 h-44 sm:inset-y-0 sm:start-[38%] sm:h-full"
                />
                <div className="absolute inset-0 -z-10 bg-linear-to-t from-ink from-45% to-transparent to-75% sm:bg-linear-to-r sm:from-ink sm:from-38% sm:to-transparent sm:to-85% rtl:sm:bg-linear-to-l" />
                <div className="flex max-w-lg flex-col items-start gap-2 p-6 pb-20 text-white sm:p-9 sm:pb-9">
                  {story.tag && <Chip tone="lime">{story.tag}</Chip>}
                  <h3 className="text-xl leading-snug font-bold sm:text-[26px]">{story.title}</h3>
                  <p className="line-clamp-2 text-sm sm:line-clamp-3">{story.body}</p>
                  <ButtonLink
                    href={`/news/${story.id}`}
                    variant="outline"
                    className="mt-2 border-white"
                  >
                    {t('home.readMore')}
                    <span className="sr-only">: {story.title}</span>
                  </ButtonLink>
                </div>
              </article>
            ))}
          </Carousel>
        ) : (
          <Card>
            <Empty icon="news" title={t('news.empty')} />
          </Card>
        )}
      </Section>

      <Section title={t('home.shortcuts')}>
        <div className="grid gap-4 md:grid-cols-2">
          {big.map(({ key, href, icon, look }) => (
            <Link
              key={key}
              href={href}
              className={cx(
                'flex min-h-28 items-center gap-4 rounded-card p-5 text-white shadow-card transition-colors',
                look,
              )}
            >
              <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-white/15">
                <Icon name={icon} className="size-7" />
              </span>
              <span className="grow">
                <span className="block text-lg font-bold">{t(`home.${key}.title`)}</span>
                <span className="block text-sm">{t(`home.${key}.text`)}</span>
              </span>
              <Icon name="chevron" />
            </Link>
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {small.map(({ key, href, icon }) => (
            <LinkCard
              key={key}
              href={href}
              icon={icon}
              title={t(`home.${key}.title`)}
              text={t(`home.${key}.text`)}
            />
          ))}
        </div>
      </Section>

      <Section
        title={f.fullDay(home.today)}
        aside={
          <Link
            href="/schedule"
            className="inline-flex min-h-11 items-center text-sm font-bold text-ink hover:underline"
          >
            {t('home.schedule')} ›
          </Link>
        }
      >
        <div className="space-y-4">
          {home.sessions.map((session) => (
            <SessionCard key={session.id} session={session}>
              <ButtonLink href={`/schedule/${home.today}`} variant="soft">
                {t('home.details')}
                <span className="sr-only">: {sessionTitle(t, session)}</span>
              </ButtonLink>
            </SessionCard>
          ))}
          {!home.sessions.length && (
            <Card>
              <Empty
                icon="calendar"
                title={t('home.noTraining')}
                text={t(home.teams.length ? 'home.noTrainingText' : 'home.noTeamText')}
              />
            </Card>
          )}
          {tomorrow && (
            <p className="flex items-center gap-2 text-sm text-slate">
              <Icon name="clock" /> {t('home.tomorrow', { list: tomorrow })}
            </p>
          )}
        </div>
      </Section>

      <Section title={t('home.events')}>
        {home.events.length ? (
          <ul className="grid gap-4 md:grid-cols-3">
            {home.events.map((event) => (
              <li key={event.id}>
                <Link
                  href={`/news/${event.id}`}
                  className="flex h-full gap-4 rounded-card border border-border bg-white p-4 shadow-card hover:border-blue"
                >
                  {event.eventAt && (
                    <span className="grid size-14 shrink-0 content-center rounded-xl bg-tint text-center leading-tight font-bold text-ink">
                      <span className="text-lg leading-5">{f.dayNumber(event.eventAt)}</span>
                      <span className="text-xs">{f.shortMonth(event.eventAt)}</span>
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block font-semibold">{event.title}</span>
                    <span className="block text-xs text-steel">
                      {f.dots(event.eventAt && f.time(event.eventAt), event.eventPlace)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Card>
            <p className="text-sm text-steel">{t('home.noEvents')}</p>
          </Card>
        )}
      </Section>
    </>
  );
}
