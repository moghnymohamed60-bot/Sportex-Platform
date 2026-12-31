import type { Standings, TeamRef } from '@/shared';
import type { ClubClient } from '../db/for-club';
import { leagueOf, leagueTable, PLAYED, type PlayedRow, resultOf } from './league';

const LAST_GAMES = 5;
const SCORERS = 8;

/** A team's league: the table, the next match, the last results and the best scorers. */
export async function leagueView(
  db: ClubClient,
  team: TeamRef,
  now: Date,
  /** Marks this member among the scorers. */
  memberId?: string,
): Promise<Standings['league']> {
  const own = await leagueOf(db, team.id);
  if (!own) return null;

  const { competition } = own;
  const inLeague = { competitionId: competition.id };
  const ourMatches = { ...inLeague, teamId: team.id };
  const [table, next, last] = await Promise.all([
    leagueTable(db, competition),
    db.match.findFirst({
      where: { ...ourMatches, status: 'SCHEDULED', startsAt: { gt: now } },
      orderBy: { startsAt: 'asc' },
    }),
    db.match.findMany({
      where: { ...ourMatches, ...PLAYED },
      include: { matchScorers: { include: { player: { include: { member: true } } } } },
      orderBy: { startsAt: 'desc' },
      take: LAST_GAMES,
    }),
  ]);
  const lastMeeting =
    next?.opponentEntryId &&
    (await db.match.findFirst({
      where: { ...ourMatches, ...PLAYED, opponentEntryId: next.opponentEntryId },
      orderBy: { startsAt: 'desc' },
    }));

  const scorers = new Map<string, NonNullable<Standings['league']>['scorers'][number]>();
  for (const row of last.flatMap((match) => match.matchScorers)) {
    const known = scorers.get(row.playerId);
    if (known) known.points += row.points;
    else {
      scorers.set(row.playerId, {
        playerId: row.playerId,
        name: row.player.member.fullName,
        position: row.player.position,
        points: row.points,
        you: row.player.memberId === memberId,
      });
    }
  }
  return {
    team,
    name: competition.name,
    season: competition.season,
    playoffPlaces: competition.playoffPlaces,
    relegationPlaces: competition.relegationPlaces,
    pointsWin: competition.pointsWin,
    table: table.map((row) => ({ ...row, own: row.entryId === own.id })),
    nextMatch: next && {
      startsAt: next.startsAt.toISOString(),
      location: next.location,
      venue: next.venue,
      round: next.round,
      opponent: next.opponentName,
      opponentEntryId: next.opponentEntryId,
      lastMeeting: lastMeeting ? resultOf(lastMeeting as PlayedRow) : null,
    },
    results: last.map((match) => {
      const [top] = match.matchScorers.toSorted((a, b) => b.points - a.points);
      return {
        ...resultOf(match as PlayedRow),
        topScorer: top ? { name: top.player.member.fullName, points: top.points } : null,
      };
    }),
    scorers: [...scorers.values()]
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
      .slice(0, SCORERS),
  };
}
