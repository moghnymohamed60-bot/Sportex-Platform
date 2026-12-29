import type { Match } from '../../generated/mysql/client';
import type { ClubClient } from '../db/for-club';
import { computeStandings, type PlayedMatch } from './standings';

/** Matches with a recorded result. */
export const PLAYED = {
  status: 'PLAYED',
  scoreFor: { not: null },
  scoreAgainst: { not: null },
} as const;
export type PlayedRow = Match & { scoreFor: number; scoreAgainst: number };

export const resultOf = (match: PlayedRow) => ({
  id: match.id,
  opponent: match.opponentName,
  startsAt: match.startsAt.toISOString(),
  venue: match.venue,
  round: match.round,
  scoreFor: match.scoreFor,
  scoreAgainst: match.scoreAgainst,
});

type Competition = {
  id: string;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
};

export async function leagueTable(db: ClubClient, competition: Competition) {
  const inLeague = { competitionId: competition.id };
  const [entries, matches] = await Promise.all([
    db.competitionEntry.findMany({ where: inLeague }),
    db.match.findMany({ where: { ...inLeague, ...PLAYED } }),
  ]);
  const shortNames = new Map(entries.map((entry) => [entry.id, entry.shortName]));
  return computeStandings(entries, matches as PlayedMatch[], competition).map((row) => ({
    ...row,
    shortName: shortNames.get(row.entryId) ?? '',
  }));
}

/** The team's entry in its latest league. */
export const leagueOf = (db: ClubClient, teamId: string) =>
  db.competitionEntry.findFirst({
    where: { teamId },
    include: { competition: true },
    orderBy: { competition: { createdAt: 'desc' } },
  });
