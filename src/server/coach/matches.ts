import type { LeagueRow, MatchRef } from '@/shared';
import type { Prisma } from '../../generated/mysql/client';
import { leagueOf, leagueTable } from '../matches/league';
import type { ClubClient } from '../db/for-club';

export const withOpponent = {
  opponentEntry: { select: { shortName: true } },
  team: {
    select: {
      name: true,
      competitionEntries: { select: { shortName: true, competitionId: true } },
    },
  },
} as const;
type MatchRow = Prisma.MatchGetPayload<{ include: typeof withOpponent }>;

const short = (name: string) => name.slice(0, 2).toLocaleUpperCase('en');

export const matchRef = (match: MatchRow): MatchRef => ({
  id: match.id,
  opponent: match.opponentName,
  opponentShort: match.opponentEntry?.shortName ?? short(match.opponentName),
  teamShort:
    match.team.competitionEntries.find((entry) => entry.competitionId === match.competitionId)
      ?.shortName ?? short(match.team.name),
  startsAt: match.startsAt.toISOString(),
  location: match.location,
  venue: match.venue,
  round: match.round,
});

export const nextMatchOf = (db: ClubClient, teamId: string, now: Date) =>
  db.match.findFirst({
    where: { teamId, status: 'SCHEDULED', startsAt: { gt: now } },
    include: withOpponent,
    orderBy: { startsAt: 'asc' },
  });

/** Matches that began and still have no result, oldest first. */
export const matchesWithoutResult = (db: ClubClient, teamId: string, now: Date) =>
  db.match.findMany({
    where: { teamId, status: 'SCHEDULED', startsAt: { lte: now } },
    include: withOpponent,
    orderBy: { startsAt: 'asc' },
  });

export async function leagueRow(db: ClubClient, teamId: string): Promise<LeagueRow | null> {
  const own = await leagueOf(db, teamId);
  if (!own) return null;
  const table = await leagueTable(db, own.competition);
  const row = table.find((entry) => entry.entryId === own.id);
  if (!row) return null;
  const { position, won, drawn, lost, points, difference } = row;
  const { name, season } = own.competition;
  return { name, season, position, of: table.length, won, drawn, lost, points, difference };
}
