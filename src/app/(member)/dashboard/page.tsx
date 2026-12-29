import { getTranslations } from 'next-intl/server';
import { Bars } from '@/components/member/bars';
import { sessionTitle } from '@/components/member/session';
import { TeamTabs } from '@/components/member/team-tabs';
import { ButtonLink } from '@/components/ui/button';
import { Avatar, Card, Chip, Empty, Meter, PageHead, Table, TimeTile } from '@/components/ui/parts';
import * as f from '@/lib/format';
import { outcome, signed } from '@/lib/ordinal';
import { idOf, titled } from '@/lib/page';
import { services } from '@/server/app';
import { requireRole } from '@/server/page';

export const generateMetadata = titled('dashboard.title');

export default async function DashboardPage({ searchParams }: PageProps<'/dashboard'>) {
  const actor = await requireRole('MEMBER');
  const team = idOf((await searchParams).team);
  const [t, { player, teams }] = await Promise.all([
    getTranslations(),
    services().training.dashboard(actor, team),
  ]);
  const head = (
    <PageHead
      trail={[{ label: t('services.title'), href: '/services' }]}
      title={t('dashboard.title')}
    >
      {player && (
        <>
          <ButtonLink href={`/standings?team=${player.team.id}`} variant="outline">
            {t('dashboard.standings')}
          </ButtonLink>
          <ButtonLink href="/schedule">{t('dashboard.viewSchedule')}</ButtonLink>
        </>
      )}
    </PageHead>
  );
  if (!player) {
    return (
      <>
        {head}
        <Card>
          <Empty icon="chart" title={t('dashboard.noTeam')} text={t('dashboard.noTeamText')}>
            <ButtonLink href="/register">{t('home.join.title')}</ButtonLink>
          </Empty>
        </Card>
      </>
    );
  }
  const none = t('dashboard.none');
  const { attendance, averageRating, ratingChange, skills, feedback } = player;
  const stats = [
    [t('dashboard.attendance'), attendance.percent === null ? none : `${attendance.percent}%`],
    [t('dashboard.sessions'), attendance.total],
    [t('dashboard.average'), averageRating === null ? none : `${averageRating}%`],
    [
      ratingChange
        ? t('dashboard.ratingVersus', { month: f.month(ratingChange.since) })
        : t('dashboard.ratingVersus', { month: none }),
      ratingChange ? t('dashboard.change', { value: signed(ratingChange.points) }) : none,
    ],
  ];
  return (
    <>
      {head}
      <TeamTabs teams={teams} current={player.team.id} base="/dashboard" />
      <section className="on-navy mb-6 rounded-[20px] border-b-[6px] border-lime bg-linear-to-r from-navy to-ink p-6 text-white sm:p-8">
        <div className="flex items-center gap-4">
          <Avatar name={player.fullName} tone="lime" className="size-18 text-2xl" />
          <div>
            <h2 className="text-2xl font-bold">{player.fullName}</h2>
            <p className="text-sm">
              {f.dots(
                player.team.name,
                player.position,
                player.shirtNo !== null && t('dashboard.shirt', { number: player.shirtNo }),
                t('dashboard.season', { season: player.team.season }),
              )}
            </p>
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="flex flex-col rounded-xl bg-navy/50 px-4 py-3">
              <dt className="text-xs">{label}</dt>
              <dd className="order-first text-2xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={t('dashboard.upcoming')}>
          {player.upNext.length ? (
            <ul className="space-y-3">
              {player.upNext.map((session) => (
                <li key={session.id} className="flex items-center gap-4 rounded-xl bg-bg p-3">
                  <TimeTile at={session.startsAt} tone={session.type === 'GYM' ? 'navy' : 'blue'} />
                  <div>
                    <p className="font-bold">{sessionTitle(t, session)}</p>
                    <p className="text-sm text-slate">
                      {f.dots(f.shortDay(session.startsAt), session.location)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-steel">{t('dashboard.nothingNext')}</p>
          )}
        </Card>
        <div className="space-y-5">
          <Card
            title={t('dashboard.skills')}
            note={
              skills?.previousMonth &&
              t('dashboard.versus', { month: f.month(skills.previousMonth) })
            }
          >
            {skills ? (
              <ul className="space-y-4">
                {skills.items.map(({ name, percent, change }) => (
                  <li key={name}>
                    <p className="mb-1 flex justify-between text-sm">
                      <span>{t(`skills.${name}`)}</span>
                      <span className="font-bold">
                        {percent}%{' '}
                        {change !== null && (
                          <span className="ms-1 text-xs font-semibold text-steel">
                            {signed(change)}
                          </span>
                        )}
                      </span>
                    </p>
                    <Meter value={percent} label={t(`skills.${name}`)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-steel">{t('dashboard.noSkills')}</p>
            )}
          </Card>
          <Card title={t('dashboard.feedback')}>
            {feedback ? (
              <figure className="rounded-xl border-s-4 border-lime bg-bg p-4">
                <blockquote className="text-sm">{feedback.body}</blockquote>
                <figcaption className="mt-2 text-xs text-slate">
                  {f.dots(
                    t('dashboard.coach', { name: feedback.coach }),
                    f.date(feedback.createdAt),
                  )}
                </figcaption>
              </figure>
            ) : (
              <p className="text-sm text-steel">{t('dashboard.noFeedback')}</p>
            )}
          </Card>
        </div>
      </div>

      <Card title={t('dashboard.ratings')} note={t('dashboard.ratingsNote')} className="mt-5">
        {player.ratings.length ? (
          <Bars
            max={100}
            line={
              averageRating === null
                ? undefined
                : {
                    size: averageRating,
                    label: t('dashboard.avgLine', { value: averageRating }),
                  }
            }
            items={player.ratings.map((rating) => ({
              key: rating.id,
              label: rating.opponent.replace(/ U\d+$/, ''),
              value: `${rating.percent}%`,
              size: rating.percent,
              text: t('dashboard.ratingOf', {
                opponent: rating.opponent,
                date: f.dayMonth(rating.startsAt),
                value: rating.percent,
              }),
            }))}
          />
        ) : (
          <p className="text-sm text-steel">{t('dashboard.noRatings')}</p>
        )}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {player.lastGames.length > 0 && (
          <Card title={t('dashboard.lastGames', { count: player.lastGames.length })}>
            <Table
              label={t('dashboard.lastGames', { count: player.lastGames.length })}
              head={[t('dashboard.match'), '', t('dashboard.points'), t('dashboard.assists')]}
            >
              {player.lastGames.map((game) => {
                const how = outcome(game);
                return (
                  <tr key={game.id}>
                    <td>
                      <span className="font-semibold">{game.opponent}</span>
                      <span className="block text-xs text-steel">{f.dayMonth(game.startsAt)}</span>
                    </td>
                    <td>
                      <Chip tone={how === 'won' ? 'lime' : how === 'lost' ? 'red' : 'grey'}>
                        {t(`result.${how}`)} {game.scoreFor}–{game.scoreAgainst}
                      </Chip>
                    </td>
                    <td className="font-bold">{game.points}</td>
                    <td>{game.assists}</td>
                  </tr>
                );
              })}
            </Table>
          </Card>
        )}
        {attendance.months.length > 0 && (
          <Card title={t('dashboard.byMonth')}>
            <Table
              label={t('dashboard.byMonth')}
              head={[t('dashboard.month'), t('dashboard.sessionsColumn'), t('dashboard.share')]}
            >
              {attendance.months.map(({ month, attended, total }) => (
                <tr key={month}>
                  <td className="font-semibold">{f.monthYear(month)}</td>
                  <td>{t('dashboard.attended', { attended, total })}</td>
                  <td className="font-bold">
                    {total ? `${Math.round((attended / total) * 100)}%` : none}
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
        )}
      </div>
    </>
  );
}
