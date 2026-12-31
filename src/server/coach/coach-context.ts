import { todayIn, type TeamRef } from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import type { ClubClient } from '../db/for-club';
import { Database } from '../db/database';
import { teamRef } from '../member/member-context';

const teamInclude = { team: { include: { sport: true } } } as const;

/** Finds the coach behind a login. A coach only ever reaches their own teams. */
export class CoachContext {
  constructor(
    private readonly prisma: Database,
    private readonly clock: Clock,
  ) {}

  async load(actor: Actor) {
    const db = this.prisma.forClub(actor.clubId);
    const [club, coach] = await Promise.all([
      this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: actor.clubId } }),
      db.staff.findFirst({ where: { userId: actor.userId, role: 'COACH', deletedAt: null } }),
    ]);
    if (!coach) throw new AppError('NOT_FOUND', 'This login has no coach record.');
    const teams = (
      await db.team.findMany({
        where: { coachId: coach.id, deletedAt: null },
        include: { sport: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
    ).map((team) => teamRef({ teamId: team.id, team }));
    const now = this.clock.now();
    const today = todayIn(club.timezone, now);
    return { db, club, coach, teams, now, today };
  }

  /** The team that was asked for, or the first one, with what every coach page starts with. */
  async forTeam(actor: Actor, teamId?: string) {
    const loaded = await this.load(actor);
    const team = pickTeam(loaded.teams, teamId);
    const { now, today, teams } = loaded;
    return { ...loaded, team, base: { now: now.toISOString(), today, teams, team } };
  }

  async player(actor: Actor, id: string) {
    const loaded = await this.load(actor);
    const player = await loaded.db.teamPlayer.findFirst({
      where: { id, leftOn: null, teamId: { in: loaded.teams.map((team) => team.id) } },
      include: { member: true, ...teamInclude },
    });
    if (!player) throw new AppError('NOT_FOUND', 'This player is not in your team.');
    return { ...loaded, player, team: teamRef(player) };
  }
}

export function pickTeam(teams: TeamRef[], teamId?: string): TeamRef | null {
  if (!teamId) return teams[0] ?? null;
  const team = teams.find(({ id }) => id === teamId);
  if (!team) throw new AppError('NOT_FOUND', 'You do not coach this team.');
  return team;
}

export const rosterOf = (db: ClubClient, teamId: string) =>
  db.teamPlayer.findMany({
    where: { teamId, leftOn: null },
    include: { member: { select: { id: true, fullName: true, userId: true, birthDate: true } } },
    orderBy: [{ shirtNo: 'asc' }, { id: 'asc' }],
  });

/**
 * The latest clearance of each member at a moment. This is the only medical table the coach
 * area reads, and only the status, the day and the doctor's name. Someone who was never
 * checked has no row and may train.
 */
export async function clearancesAt(db: ClubClient, memberIds: string[], at: Date) {
  const rows = await db.clearance.findMany({
    where: { memberId: { in: memberIds }, effectiveAt: { lte: at } },
    select: {
      memberId: true,
      status: true,
      effectiveAt: true,
      doctor: { select: { fullName: true } },
    },
    orderBy: [{ effectiveAt: 'asc' }, { id: 'asc' }],
  });
  const latest = new Map(rows.map((row) => [row.memberId, row]));
  return {
    of: (memberId: string) => latest.get(memberId) ?? null,
    onHold: (memberId: string) => latest.get(memberId)?.status === 'MEDICAL_HOLD',
  };
}
