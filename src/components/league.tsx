import { useTranslations } from 'next-intl';
import { Card, Chip, Table } from '@/components/ui/parts';
import { cx } from '@/lib/cx';
import * as f from '@/lib/format';
import { ordinal, outcome, signed } from '@/lib/ordinal';
import type { Standings } from '@/shared';

type League = NonNullable<Standings['league']>;
const range = (from: number, to: number) => (from === to ? `${from}` : `${from}–${to}`);

/** The place of the team, its results and its best scorers. Players and coaches see the same. */
export function LeagueView({ league }: { league: League }) {
  const t = useTranslations();
  const { table, playoffPlaces, relegationPlaces, results, scorers, nextMatch } = league;
  const own = table.find((entry) => entry.own);
  const rival = table.find((entry) => entry.entryId === nextMatch?.opponentEntryId);
  const top = scorers[0]?.points ?? 0;
  return (
    <div className="space-y-5">
      {own && (
        <section className="on-navy rounded-[20px] border-b-[6px] border-lime bg-linear-to-r from-navy to-ink p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">{league.team.name}</h2>
              <p className="text-sm">{f.dots(league.name, league.season)}</p>
            </div>
            <Chip tone="lime">
              {t('standings.placePoints', {
                place: ordinal(t, own.position),
                points: t('standings.pts', { count: own.points }),
              })}
            </Chip>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              [
                t(own.drawn ? 'standings.wonDrawnLost' : 'standings.wonLost'),
                (own.drawn ? [own.won, own.drawn, own.lost] : [own.won, own.lost]).join('–'),
              ],
              [t('standings.for'), own.pointsFor],
              [t('standings.against'), own.pointsAgainst],
              [t('standings.difference'), signed(own.difference)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col rounded-xl bg-navy/50 px-4 py-3">
                <dt className="text-xs">{label}</dt>
                <dd className="order-first text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <Card
        title={t('standings.position')}
        note={own && `${ordinal(t, own.position)} ${t('standings.of', { count: table.length })}`}
      >
        <ol className="flex gap-1.5">
          {table.map((entry) => (
            <li
              key={entry.entryId}
              title={`${entry.position}. ${entry.name}`}
              className={cx(
                'grid h-11 min-w-0 flex-1 place-items-center rounded-lg text-sm font-bold',
                entry.own
                  ? 'bg-blue text-white'
                  : entry.position <= playoffPlaces
                    ? 'bg-lime-tint text-lime-dark'
                    : entry.position > table.length - relegationPlaces
                      ? 'bg-red-tint text-red'
                      : 'bg-bg text-slate',
              )}
            >
              <span aria-hidden>{entry.position}</span>
              <span className="sr-only">
                {t('standings.row', {
                  place: ordinal(t, entry.position),
                  team: entry.name,
                  points: t('standings.pts', { count: entry.points }),
                })}
              </span>
            </li>
          ))}
        </ol>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-steel">
          {playoffPlaces > 0 && (
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-3 rounded border border-lime-dark bg-lime-tint" />
              {t('standings.playoffs', { range: range(1, playoffPlaces) })}
            </li>
          )}
          {relegationPlaces > 0 && (
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-3 rounded border border-red bg-red-tint" />
              {t('standings.relegation', {
                range: range(table.length - relegationPlaces + 1, table.length),
              })}
            </li>
          )}
        </ul>
      </Card>

      {nextMatch && own && (
        <Card
          title={t('standings.next')}
          aside={
            nextMatch.round !== null && (
              <Chip>{t('standings.round', { round: nextMatch.round })}</Chip>
            )
          }
        >
          <div className="grid items-center gap-3 rounded-xl bg-bg p-5 text-center sm:grid-cols-[1fr_auto_1fr]">
            <p className="text-lg font-bold">{own.name}</p>
            <div>
              <p className="text-2xl font-bold text-ink">{f.time(nextMatch.startsAt)}</p>
              <p className="text-sm text-slate">
                {f.dots(
                  f.shortDay(nextMatch.startsAt),
                  nextMatch.location,
                  t(`venue.${nextMatch.venue}`),
                )}
              </p>
            </div>
            <p className="text-lg font-bold">{nextMatch.opponent}</p>
          </div>
          {nextMatch.lastMeeting && (
            <p className="mt-3 text-sm">
              <span className="text-steel">
                {t('standings.lastMeeting')}, {f.dayMonth(nextMatch.lastMeeting.startsAt)}:{' '}
              </span>
              {t('standings.score', {
                outcome: t(`result.${outcome(nextMatch.lastMeeting)}`),
                score: `${nextMatch.lastMeeting.scoreFor}–${nextMatch.lastMeeting.scoreAgainst}`,
                venue: t(`standings.at.${nextMatch.lastMeeting.venue}`),
              })}
            </p>
          )}
          {rival && (
            <p className="mt-1 text-sm text-steel">
              {t('standings.stake', {
                team: rival.name,
                place: ordinal(t, rival.position),
                points: t('standings.pts', { count: rival.points }),
                total: own.points + league.pointsWin,
              })}
            </p>
          )}
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={t('standings.results')}>
          <ul className="space-y-3">
            {results.map((result) => {
              const how = outcome(result);
              return (
                <li key={result.id} className="rounded-xl bg-bg p-4">
                  <p className="flex items-center gap-3">
                    <span className="grow font-bold">
                      {t('session.versus', { opponent: result.opponent })}
                    </span>
                    <span className="font-bold">
                      {result.scoreFor}–{result.scoreAgainst}
                    </span>
                    <Chip tone={how === 'won' ? 'lime' : how === 'lost' ? 'red' : 'grey'}>
                      {t(`result.${how}`)}
                    </Chip>
                  </p>
                  <p className="text-xs text-slate">
                    {f.dots(
                      f.shortDay(result.startsAt),
                      result.round !== null && t('standings.round', { round: result.round }),
                      t(`venue.${result.venue}`),
                      result.topScorer && t('standings.topScorer', result.topScorer),
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title={t('standings.scorers')}>
          <ol className="space-y-4">
            {scorers.map((scorer, index) => (
              <li key={scorer.playerId} className="flex items-center gap-3 text-sm">
                <span className="w-5 font-bold text-steel">{index + 1}</span>
                <span className="grow">
                  <span className="mb-1 flex justify-between">
                    <span className={scorer.you ? 'font-bold' : 'font-semibold'}>
                      {scorer.you ? t('standings.you', { name: scorer.name }) : scorer.name}
                    </span>
                    <span className="font-bold">
                      {t('standings.pts', { count: scorer.points })}
                    </span>
                  </span>
                  <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-border">
                    <span
                      className="block h-full rounded-full bg-blue"
                      style={{ width: `${top ? (scorer.points / top) * 100 : 0}%` }}
                    />
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card title={t('standings.leagueTable')}>
        <Table
          label={t('standings.leagueTable')}
          head={[
            '#',
            t('standings.team'),
            t('standings.played'),
            t('standings.won'),
            ...(table.some((entry) => entry.drawn) ? [t('standings.drawn')] : []),
            t('standings.lost'),
            t('standings.for'),
            t('standings.against'),
            t('standings.difference'),
            t('standings.points'),
          ]}
        >
          {table.map((entry) => (
            <tr key={entry.entryId} className={entry.own ? 'bg-tint font-bold' : ''}>
              <td className="ps-2">{entry.position}</td>
              <td className="font-semibold">{entry.name}</td>
              <td>{entry.played}</td>
              <td>{entry.won}</td>
              {table.some(({ drawn }) => drawn) && <td>{entry.drawn}</td>}
              <td>{entry.lost}</td>
              <td>{entry.pointsFor}</td>
              <td>{entry.pointsAgainst}</td>
              <td>{signed(entry.difference)}</td>
              <td className="font-bold">{entry.points}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
