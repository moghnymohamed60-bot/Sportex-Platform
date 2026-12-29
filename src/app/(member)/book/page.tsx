import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Photo } from '@/components/photo';
import { ActionButton } from '@/components/ui/action';
import { ButtonLink } from '@/components/ui/button';
import { Card, Chip, Empty, PageHead, Section } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { one, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('book.title');

export default async function BookPage({ searchParams }: PageProps<'/book'>) {
  const actor = await requireRole('MEMBER');
  const wanted = one((await searchParams).sport);
  const [t, { courts, openGames }] = await Promise.all([
    getTranslations(),
    services().bookings.courts(actor),
  ]);
  const sports = [...new Set(courts.map((court) => court.sport))];
  const sport = sports.find((name) => name === wanted);
  const shown = sport ? courts.filter((court) => court.sport === sport) : courts;
  const money = (amount: number) => t('common.money', { amount: f.pounds(amount) });
  return (
    <>
      <PageHead
        trail={[{ label: t('services.title'), href: '/services' }]}
        title={t('book.title')}
        subtitle={t('book.subtitle')}
      />
      {courts.length ? (
        <>
          <nav aria-label={t('book.filter')} className="mb-5 flex flex-wrap gap-2">
            {[undefined, ...sports].map((name) => (
              <Link
                key={name ?? 'all'}
                href={name ? `/book?sport=${encodeURIComponent(name)}` : '/book'}
                aria-current={name === sport ? 'true' : undefined}
                className={cx(
                  'inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-bold',
                  name === sport
                    ? 'border-blue bg-blue text-white'
                    : 'border-border bg-white text-navy hover:border-blue',
                )}
              >
                {name ?? t('book.all')}
              </Link>
            ))}
          </nav>
          <ul className="grid gap-5 md:grid-cols-2">
            {shown.map((court, index) => (
              <li
                key={court.id}
                className="flex flex-col overflow-hidden rounded-card border border-border bg-white shadow-card"
              >
                <Photo
                  id={court.imageId}
                  sizes="(min-width: 768px) 540px, 100vw"
                  loading={index < 2 ? 'eager' : 'lazy'}
                  className="aspect-video w-full"
                />
                <div className="flex grow flex-wrap items-center gap-4 p-5">
                  <div className="grow">
                    <h2 className="text-lg font-bold">{court.name}</h2>
                    <p className="text-sm text-steel">
                      {f.dots(court.surface, t('book.players', { count: court.players }))}
                    </p>
                    <p className="font-bold text-ink">
                      {t('book.perHour', { price: money(court.pricePiastres) })}
                    </p>
                  </div>
                  <ButtonLink
                    href={`/book/${court.id}`}
                    aria-label={t('book.viewTimesOf', { court: court.name })}
                  >
                    {t('book.viewTimes')}
                  </ButtonLink>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Card>
          <Empty icon="court" title={t('book.empty')} text={t('book.emptyText')} />
        </Card>
      )}
      {openGames.length > 0 && (
        <Section title={t('book.openGames')}>
          <p className="-mt-2 mb-3 text-sm text-slate">{t('book.openGamesText')}</p>
          <ul className="grid gap-4 md:grid-cols-2">
            {openGames.map((game) => {
              const when = f.dots(
                game.hours[0] && f.shortDay(game.hours[0]),
                f.hourRanges(game.hours),
              );
              const names = { court: game.courtName, when };
              return (
                <li key={game.bookingId}>
                  <Card className="flex flex-wrap items-center gap-3">
                    <div className="grow">
                      <p className="font-bold">{game.courtName}</p>
                      <p className="text-sm text-ink">{when}</p>
                      <p className="text-xs text-steel">
                        {game.mine ? t('book.yours') : t('book.host', { name: game.host })}
                      </p>
                    </div>
                    <Chip tone={game.spotsLeft ? 'lime' : 'grey'}>
                      {game.spotsLeft ? t('book.spots', { count: game.spotsLeft }) : t('book.full')}
                    </Chip>
                    {game.mine ? (
                      <ButtonLink href={`/bookings/${game.bookingId}`} variant="soft">
                        {t('home.details')}
                      </ButtonLink>
                    ) : (
                      <ActionButton
                        method={game.joined ? 'DELETE' : 'PUT'}
                        path={`bookings/${game.bookingId}/players/me`}
                        variant={game.joined ? 'outline' : 'primary'}
                        disabled={!game.joined && !game.spotsLeft}
                        done={t(game.joined ? 'book.left' : 'book.joined')}
                        aria-label={t(game.joined ? 'book.leaveOf' : 'book.joinOf', names)}
                      >
                        {t(game.joined ? 'book.leave' : 'book.join')}
                      </ActionButton>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </>
  );
}
