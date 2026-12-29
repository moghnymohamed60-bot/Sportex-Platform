import { PLAYED } from '../matches/league';
import type { ClubClient } from '../db/for-club';

/** Sessions missed on the doctor's orders do not count against the player. */
export const COUNTED = { status: { not: 'EXCUSED_MEDICAL' } } as const;

/** Null before the first counted session. */
export const percentOf = (attended: number, total: number) =>
  total ? Math.round((attended / total) * 100) : null;

const RATED_MATCHES = 6;

/** The average rating over the last rated matches, as a percentage. */
export async function averageRatingOf(db: ClubClient, playerId: string): Promise<number | null> {
  const rows = await db.playerStat.findMany({
    where: { playerId, ratingPercent: { not: null }, match: PLAYED },
    select: { ratingPercent: true },
    orderBy: { match: { startsAt: 'desc' } },
    take: RATED_MATCHES,
  });
  const sum = rows.reduce((total, row) => total + (row.ratingPercent ?? 0), 0);
  return rows.length ? Math.round(sum / rows.length) : null;
}
