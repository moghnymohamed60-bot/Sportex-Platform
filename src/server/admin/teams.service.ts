import {
  ageOn,
  outsideAgeGroup,
  shortTeamName,
  todayIn,
  type AdminTeam,
  type AdminTeamPage,
  type AdminTeams,
  type SaveTeamInput,
} from '@/shared';
import type { Prisma } from '../../generated/mysql/client';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { clearancesAt } from '../coach/coach-context';
import { Database } from '../db/database';
import { lockClub } from '../db/numbering';
import { AppError } from '../errors';
import { isoDay } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';

const TWO_WEEKS = 14 * 24 * 60 * 60_000;
const playing = { leftOn: null };
const details = {
  sport: true,
  coach: true,
  teamPlayers: { where: playing, select: { memberId: true } },
} as const satisfies Prisma.TeamInclude;
type Row = Prisma.TeamGetPayload<{ include: typeof details }>;
type Group = Pick<Row, 'id' | 'sportId' | 'kind' | 'gender' | 'bornFrom' | 'bornTo'>;

const teamName = (team: { name: string; sport: { name: string } }) =>
  `${team.sport.name} ${shortTeamName(team.name)}`;
const accepts = (team: { gender: string }, person: { gender: string }) =>
  team.gender === 'MIXED' || team.gender === person.gender;

/** The team of the same sport whose players are just older. */
export function nextAgeGroup<T extends Group>(team: Group, teams: T[]): T | null {
  const { bornFrom } = team;
  if (bornFrom === null) return null;
  return (
    teams
      .filter(
        (other) =>
          other.id !== team.id &&
          other.sportId === team.sportId &&
          other.kind !== 'PROGRAMME' &&
          (other.gender === team.gender || other.gender === 'MIXED' || team.gender === 'MIXED') &&
          other.bornTo !== null &&
          other.bornTo < bornFrom,
      )
      .sort((a, b) => (b.bornTo as number) - (a.bornTo as number))[0] ?? null
  );
}

/** Which player is in which team, and who coaches it. */
export class TeamsService {
  constructor(
    private readonly prisma: Database,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  async list(actor: Actor): Promise<AdminTeams> {
    const db = this.prisma.forClub(actor.clubId);
    const [rows, coaches] = await Promise.all([
      this.rows(actor),
      db.staff.findMany({
        where: { role: 'COACH', deletedAt: null },
        orderBy: { fullName: 'asc' },
      }),
    ]);
    return {
      teams: await this.views(actor, rows),
      coaches: coaches.map(({ id, fullName }) => ({ id, name: fullName })),
    };
  }

  async team(actor: Actor, id: string): Promise<AdminTeamPage> {
    const db = this.prisma.forClub(actor.clubId);
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: actor.clubId },
    });
    const now = this.clock.now();
    const today = todayIn(club.timezone, now);
    const rows = await this.rows(actor);
    const row = rows.find((team) => team.id === id);
    if (!row) throw noTeam();
    const [views, players, clearances] = await Promise.all([
      this.views(actor, [row]),
      db.teamPlayer.findMany({
        where: { teamId: id, ...playing },
        include: { member: true },
        orderBy: [{ member: { fullName: 'asc' } }, { id: 'asc' }],
      }),
      clearancesAt(
        db,
        row.teamPlayers.map(({ memberId }) => memberId),
        now,
      ),
    ]);
    const next = nextAgeGroup(row, rows);
    return {
      team: views[0] as AdminTeam,
      players: players.map(({ id: playerId, member, shirtNo }) => {
        const birthDate = isoDay(member.birthDate);
        return {
          id: playerId,
          name: member.fullName,
          memberNo: member.membershipNo,
          age: ageOn(today, birthDate),
          shirtNo,
          outsideAge: outsideAgeGroup(row, birthDate),
          onHold: clearances.onHold(member.id),
        };
      }),
      next: next && { id: next.id, name: teamName(next) },
      others: rows
        .filter((other) => other.sportId === row.sportId && other.id !== id)
        .map((other) => ({
          id: other.id,
          name: teamName(other),
          free: Math.max(other.capacity - other.teamPlayers.length, 0),
        })),
    };
  }

  /** Moves a player to another team of the same sport. What they did in the old team stays. */
  async move(actor: Actor, playerId: string, teamId: string): Promise<{ team: string }> {
    const { clubId, userId } = actor;
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: clubId } });
    const today = new Date(todayIn(club.timezone, this.clock.now()));
    const moved = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      // Registrations lock the team, so the last place is not given twice.
      await tx.$queryRaw`SELECT id FROM teams WHERE id = ${teamId} AND club_id = ${clubId} FOR UPDATE`;
      const [player, target] = await Promise.all([
        tx.teamPlayer.findFirst({
          where: { id: playerId, clubId, ...playing },
          include: { member: true, team: true },
        }),
        tx.team.findFirst({
          where: { id: teamId, clubId, deletedAt: null },
          include: { sport: true, coach: true },
        }),
      ]);
      if (!player) throw new AppError('NOT_FOUND', 'This player is not in a team.');
      if (!target) throw noTeam();
      const { member, team } = player;
      if (team.id === teamId) throw new AppError('CONFLICT', 'The player is already in this team.');
      if (team.sportId !== target.sportId) {
        throw new AppError('CONFLICT', 'A player can only move inside the same sport.');
      }
      if (!accepts(target, member)) {
        throw new AppError('CONFLICT', 'This team is not for this player.');
      }
      const place = { teamId_memberId: { teamId, memberId: member.id } };
      const [taken, there] = await Promise.all([
        tx.teamPlayer.count({ where: { clubId, teamId, ...playing } }),
        tx.teamPlayer.findUnique({ where: place }),
      ]);
      if (there && !there.leftOn) {
        throw new AppError('CONFLICT', 'The player is already in this team.');
      }
      if (taken >= target.capacity) throw new AppError('TEAM_FULL', 'This team is full.');
      await tx.teamPlayer.update({
        where: { id: playerId },
        data: { leftOn: today, shirtNo: null },
      });
      await tx.teamPlayer.upsert({
        where: place,
        create: { clubId, teamId, memberId: member.id, joinedOn: today },
        update: { leftOn: null, joinedOn: today },
      });
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: userId,
          action: 'PLAYER_MOVED',
          entity: 'team_player',
          entityId: playerId,
          detail: { from: team.id, to: teamId },
        },
      });
      return { member, target };
    });
    const team = teamName(moved.target);
    const notice = {
      clubId,
      type: 'REGISTRATION' as const,
      body: `${moved.member.fullName}, ${team}`,
    };
    // A child without a login has a parent who reads the notices.
    const readers = moved.member.userId
      ? [moved.member.userId]
      : await this.parentsOf(clubId, moved.member.id);
    for (const reader of readers) {
      await this.notifier.send({
        ...notice,
        userId: reader,
        title: 'Moved to another team',
        deepLink: '/schedule',
      });
    }
    if (moved.target.coach) {
      await this.notifier.send({
        ...notice,
        userId: moved.target.coach.userId,
        title: 'New player in your team',
        deepLink: `/coach/players?team=${teamId}`,
      });
    }
    return { team };
  }

  async save(actor: Actor, id: string, input: SaveTeamInput): Promise<void> {
    const { clubId, userId } = actor;
    const db = this.prisma.forClub(clubId);
    const coach = input.coachId
      ? await db.staff.findFirst({
          where: { id: input.coachId, role: 'COACH', deletedAt: null },
        })
      : null;
    if (input.coachId && !coach) {
      throw new AppError('VALIDATION_FAILED', 'Choose a coach from the list.', {
        coachId: 'Choose a coach from the list.',
      });
    }
    const team = await this.prisma.unscoped.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM teams WHERE id = ${id} AND club_id = ${clubId} FOR UPDATE`;
      const old = await tx.team.findFirst({
        where: { id, clubId, deletedAt: null },
        include: { sport: true },
      });
      if (!old) throw noTeam();
      const taken = await tx.teamPlayer.count({ where: { clubId, teamId: id, ...playing } });
      if (input.capacity < taken) {
        const message = `${taken} players are already in this team.`;
        throw new AppError('CONFLICT', message, { capacity: message });
      }
      await tx.team.update({ where: { id }, data: input });
      await tx.auditLog.create({
        data: { clubId, actorId: userId, action: 'TEAM_SAVED', entity: 'team', entityId: id },
      });
      return old;
    });
    if (coach && coach.id !== team.coachId) {
      await this.notifier.send({
        clubId,
        userId: coach.userId,
        type: 'TRAINING',
        title: 'You have a new team',
        body: teamName(team),
        deepLink: `/coach/players?team=${id}`,
      });
    }
  }

  private async parentsOf(clubId: string, memberId: string) {
    const links = await this.prisma.forClub(clubId).familyLink.findMany({
      where: { memberId, relation: { in: ['SON', 'DAUGHTER'] } },
      include: { owner: { select: { userId: true } } },
    });
    return links.flatMap(({ owner }) => owner.userId ?? []);
  }

  private rows(actor: Actor) {
    return this.prisma.forClub(actor.clubId).team.findMany({
      where: { deletedAt: null, sport: { isActive: true } },
      include: details,
      orderBy: [{ sport: { name: 'asc' } }, { bornFrom: 'desc' }, { id: 'asc' }],
    });
  }

  private async views(actor: Actor, rows: Row[]): Promise<AdminTeam[]> {
    const db = this.prisma.forClub(actor.clubId);
    const now = this.clock.now();
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: actor.clubId },
    });
    const [sessions, clearances] = await Promise.all([
      db.session.findMany({
        where: {
          teamId: { in: rows.map(({ id }) => id) },
          deletedAt: null,
          type: { in: ['COURT', 'GYM'] },
          startsAt: { gte: now, lt: new Date(now.getTime() + TWO_WEEKS) },
        },
        select: { teamId: true, startsAt: true, location: true },
        orderBy: { startsAt: 'asc' },
      }),
      clearancesAt(
        db,
        rows.flatMap(({ teamPlayers }) => teamPlayers.map(({ memberId }) => memberId)),
        now,
      ),
    ]);
    return rows.map((row) => {
      const own = sessions.filter(({ teamId }) => teamId === row.id);
      const days = own.map(({ startsAt }) =>
        new Date(`${todayIn(club.timezone, startsAt)}T00:00:00Z`).getUTCDay(),
      );
      return {
        id: row.id,
        name: teamName(row),
        sport: row.sport.name,
        bornFrom: row.bornFrom,
        bornTo: row.bornTo,
        coach: row.coach && { id: row.coach.id, name: row.coach.fullName },
        players: row.teamPlayers.length,
        capacity: row.capacity,
        onHold: row.teamPlayers.filter(({ memberId }) => clearances.onHold(memberId)).length,
        trainingDays: [...new Set(days)].sort(),
        place: own.find(({ location }) => location)?.location ?? null,
      };
    });
  }
}

const noTeam = () => new AppError('NOT_FOUND', 'This team does not exist.');
