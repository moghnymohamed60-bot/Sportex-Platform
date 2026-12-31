import {
  addDays,
  shortTeamName,
  todayIn,
  weekStart,
  zonedToUtc,
  type AdjustPage,
  type AdjustSessionInput,
  type AdminSession,
  type AdminWeek,
  type AdminWeekQuery,
} from '@/shared';
import type { Prisma } from '../../generated/mysql/client';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { cancelSession } from '../coach/cancel-session';
import { dayText, timeText } from '../coach/text';
import { Database } from '../db/database';
import { lockClub } from '../db/numbering';
import { AppError } from '../errors';
import { COUNTED } from '../member/player-numbers';
import { NotifierService } from '../notifications/notifier.service';
import { placeTaken } from './places';

const details = {
  team: { include: { sport: true, coach: true } },
  facility: true,
  match: true,
  attendances: { where: COUNTED, select: { status: true } },
} as const satisfies Prisma.SessionInclude;
type Row = Prisma.SessionGetPayload<{ include: typeof details }>;

const teamName = ({ team }: Pick<Row, 'team'>) => `${team.sport.name} ${shortTeamName(team.name)}`;

/** Training and matches of the whole club, for its office. */
export class ScheduleService {
  constructor(
    private readonly prisma: Database,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  async week(actor: Actor, { day, sport }: AdminWeekQuery): Promise<AdminWeek> {
    const { db, club, now, today } = await this.load(actor);
    const from = weekStart(day ?? today);
    const [sports, rows] = await Promise.all([
      db.sport.findMany({
        where: { isActive: true, teams: { some: { deletedAt: null } } },
        orderBy: { name: 'asc' },
      }),
      db.session.findMany({
        where: {
          type: { not: 'REST' },
          startsAt: {
            gte: zonedToUtc(from, '00:00', club.timezone),
            lt: zonedToUtc(addDays(from, 7), '00:00', club.timezone),
          },
          // A session that was called off stays in the list. One that was replaced does not.
          OR: [{ deletedAt: null }, { cancelledAt: { not: null } }],
          team: { deletedAt: null, ...(sport && { sportId: sport }) },
        },
        include: details,
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      }),
    ]);
    return {
      now: now.toISOString(),
      today,
      from,
      sports: sports.map(({ id, name }) => ({ id, name })),
      sport: sports.find(({ id }) => id === sport)?.id ?? null,
      sessions: rows.map((row) => view(row, now)),
    };
  }

  async session(actor: Actor, id: string): Promise<AdjustPage> {
    const { db, now, today } = await this.load(actor);
    const [row, places] = await Promise.all([
      db.session.findFirst({ where: { id, type: { not: 'REST' } }, include: details }),
      db.facility.findMany({
        where: { isActive: true, kind: { not: 'CLUBHOUSE' } },
        orderBy: { name: 'asc' },
      }),
    ]);
    if (!row) throw gone();
    return {
      today,
      session: view(row, now),
      coach: row.team.coach?.fullName ?? null,
      places: places.map(({ id: placeId, name }) => ({ id: placeId, name })),
    };
  }

  /** Another court or time, for one day or for every week that is still to come. */
  async adjust(actor: Actor, id: string, input: AdjustSessionInput): Promise<{ changed: number }> {
    const { db, club, now } = await this.load(actor);
    const { clubId, userId } = actor;
    const zone = club.timezone;
    const { row, day } = await this.open(actor, id);
    const { planSessionId } = row;
    if (input.everyWeek && !planSessionId) {
      throw new AppError('CONFLICT', 'This session does not repeat every week.');
    }
    if (input.everyWeek && input.day !== day) {
      throw new AppError('VALIDATION_FAILED', 'Only one session can move to another day.', {
        day: 'Only one session can move to another day.',
      });
    }
    const facility = input.facilityId
      ? await db.facility.findFirst({ where: { id: input.facilityId, isActive: true } })
      : null;
    if (input.facilityId && !facility) {
      throw new AppError('VALIDATION_FAILED', 'Choose a place from the list.', {
        facilityId: 'Choose a place from the list.',
      });
    }
    if (input.everyWeek && !facility) {
      throw new AppError('VALIDATION_FAILED', 'Choose a place from the list.', {
        facilityId: 'Choose a place from the list.',
      });
    }
    const changed = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const rows = input.everyWeek
        ? await tx.session.findMany({
            where: { clubId, planSessionId, deletedAt: null, startsAt: { gte: row.startsAt } },
            orderBy: { startsAt: 'asc' },
          })
        : [row];
      const moved = rows.map((session) => {
        const on = input.everyWeek ? todayIn(zone, session.startsAt) : input.day;
        return {
          id: session.id,
          startsAt: zonedToUtc(on, input.from, zone),
          endsAt: zonedToUtc(on, input.to, zone),
        };
      });
      if (moved.some(({ startsAt }) => startsAt <= now)) {
        throw new AppError('VALIDATION_FAILED', 'Choose a time that is still to come.', {
          from: 'Choose a time that is still to come.',
        });
      }
      const except = moved.map((session) => session.id);
      for (const { startsAt, endsAt } of moved) {
        const on = dayText(startsAt, zone);
        const own = await tx.session.findFirst({
          where: {
            clubId,
            teamId: row.teamId,
            deletedAt: null,
            type: { not: 'REST' },
            id: { notIn: except },
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
          },
        });
        if (own) {
          throw new AppError('CONFLICT', `The team already has “${own.title}” then, on ${on}.`);
        }
        const taken =
          facility &&
          (await placeTaken(tx, { clubId, facilityId: facility.id, startsAt, endsAt, except }));
        if (facility && taken) {
          const why = taken === 'MAINTENANCE' ? 'closed for maintenance' : 'booked';
          const message = `${facility.name} is ${why} then, on ${on}.`;
          throw new AppError('CONFLICT', message, { facilityId: message });
        }
      }
      const place = facility ? { facilityId: facility.id, location: facility.name } : {};
      for (const { id: sessionId, startsAt, endsAt } of moved) {
        await tx.session.update({ where: { id: sessionId }, data: { startsAt, endsAt, ...place } });
      }
      await tx.match.updateMany({
        where: { clubId, sessionId: id, status: 'SCHEDULED' },
        data: { startsAt: moved[0]?.startsAt, ...(facility && { location: facility.name }) },
      });
      if (input.everyWeek && planSessionId) {
        await tx.trainingPlanSession.update({
          where: { id: planSessionId },
          data: { startsAt: input.from, endsAt: input.to, facilityId: facility?.id },
        });
      }
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: userId,
          action: 'SESSION_CHANGED',
          entity: 'session',
          entityId: id,
          detail: { sessions: moved.length },
        },
      });
      return moved.length;
    });
    const first = zonedToUtc(input.day, input.from, zone);
    await this.tellTeam(actor, row, {
      title: `Changed: ${teamName(row)}, ${row.title}`,
      body: [
        input.everyWeek ? `Every week from ${dayText(first, zone)}` : dayText(first, zone),
        timeText(first, zone),
        facility?.name ?? row.location,
      ]
        .filter(Boolean)
        .join(', '),
    });
    return { changed };
  }

  async cancel(actor: Actor, id: string): Promise<{ notified: number }> {
    const { club, now } = await this.load(actor);
    const { row } = await this.open(actor, id);
    await this.prisma.unscoped.$transaction((tx) => cancelSession(tx, { ...actor, id, now }));
    const { startsAt } = row;
    const notified = await this.tellTeam(actor, row, {
      title: `Cancelled: ${teamName(row)}, ${row.title}`,
      body: `${dayText(startsAt, club.timezone)}, ${timeText(startsAt, club.timezone)}`,
    });
    return { notified };
  }

  /** A session that can still be changed. */
  private async open(actor: Actor, id: string) {
    const { db, club, now } = await this.load(actor);
    const row = await db.session.findFirst({
      where: { id, type: { not: 'REST' } },
      include: details,
    });
    if (!row) throw gone();
    if (row.deletedAt) throw new AppError('CONFLICT', 'This session was already called off.');
    if (row.startsAt <= now) throw new AppError('CONFLICT', 'This session has already started.');
    return { row, day: todayIn(club.timezone, row.startsAt) };
  }

  /** The players and their coach. */
  private async tellTeam(actor: Actor, row: Row, notice: { title: string; body: string }) {
    const { clubId } = actor;
    const type = row.type === 'MATCH' ? ('MATCH' as const) : ('TRAINING' as const);
    const players = await this.prisma.forClub(clubId).teamPlayer.findMany({
      where: { teamId: row.teamId, leftOn: null },
      include: { member: { select: { userId: true } } },
    });
    for (const { member } of players) {
      if (!member.userId) continue;
      await this.notifier.send({
        clubId,
        userId: member.userId,
        type,
        deepLink: '/schedule',
        ...notice,
      });
    }
    const { coach } = row.team;
    if (coach) {
      await this.notifier.send({
        clubId,
        userId: coach.userId,
        type,
        deepLink: '/coach/plan',
        ...notice,
      });
    }
    return players.length;
  }

  private async load(actor: Actor) {
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: actor.clubId },
    });
    const now = this.clock.now();
    return {
      db: this.prisma.forClub(actor.clubId),
      club,
      now,
      today: todayIn(club.timezone, now),
    };
  }
}

const gone = () => new AppError('NOT_FOUND', 'This session was not found.');

function view(row: Row, now: Date): AdminSession {
  const { match, attendances } = row;
  return {
    id: row.id,
    team: { id: row.teamId, name: teamName(row) },
    type: row.type as AdminSession['type'],
    title: row.title,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    place: row.facility?.name ?? row.location,
    facilityId: row.facilityId,
    state: row.deletedAt
      ? 'CANCELLED'
      : row.startsAt > now
        ? 'UPCOMING'
        : row.endsAt > now
          ? 'NOW'
          : 'DONE',
    attendance: attendances.length
      ? {
          attended: attendances.filter(({ status }) => status === 'ATTENDED').length,
          total: attendances.length,
        }
      : null,
    match: match && {
      opponent: match.opponentName,
      scoreFor: match.status === 'PLAYED' ? match.scoreFor : null,
      scoreAgainst: match.status === 'PLAYED' ? match.scoreAgainst : null,
    },
    weekly: !!row.planSessionId,
  };
}
