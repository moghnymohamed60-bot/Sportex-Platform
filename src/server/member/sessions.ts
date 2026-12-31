import { addDays, shortTeamName, zonedToUtc, type Session } from '@/shared';
import type { Prisma } from '../../generated/mysql/client';
import type { ClubClient } from '../db/for-club';

/** Sessions that start on the club's calendar days `from` up to and including `to`. */
export async function sessionsBetween(
  db: ClubClient,
  teamIds: string[],
  from: string,
  to: string,
  timeZone: string,
): Promise<Session[]> {
  return findSessions(db, teamIds, {
    startsAt: {
      gte: zonedToUtc(from, '00:00', timeZone),
      lt: zonedToUtc(addDays(to, 1), '00:00', timeZone),
    },
  });
}

/** The next sessions that have not ended. Rest days are not listed. */
export function nextSessions(db: ClubClient, teamIds: string[], now: Date, take: number) {
  return findSessions(db, teamIds, { endsAt: { gt: now }, type: { not: 'REST' } }, take);
}

export async function sessionById(db: ClubClient, teamId: string, id: string): Promise<Session> {
  const [session] = await findSessions(db, [teamId], { id });
  if (!session) throw new Error('The session is gone');
  return session;
}

async function findSessions(
  db: ClubClient,
  teamIds: string[],
  where: Prisma.SessionWhereInput,
  take?: number,
): Promise<Session[]> {
  if (teamIds.length === 0) return [];
  const rows = await db.session.findMany({
    where: { ...where, teamId: { in: teamIds }, deletedAt: null },
    include: { team: { include: { sport: true } }, match: true },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    take,
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    location: row.location,
    summary: row.summary,
    drills: row.drills as Session['drills'],
    note: row.note,
    teamName: `${row.team.sport.name} ${shortTeamName(row.team.name)}`,
    match: row.match && { opponent: row.match.opponentName, venue: row.match.venue },
  }));
}
