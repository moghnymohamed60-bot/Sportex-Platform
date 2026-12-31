import {
  addDays,
  todayIn,
  weekStart,
  zonedToUtc,
  type CoachHome,
  type CoachPlan,
  type CoachSession,
  type CreateSessionInput,
  type Places,
  type PlacesQuery,
  type SessionAdded,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { lockClub } from '../db/numbering';
import { leagueOf } from '../matches/league';
import { COUNTED, percentOf } from '../member/player-numbers';
import { nextSessions, sessionById, sessionsBetween } from '../member/sessions';
import { NotifierService } from '../notifications/notifier.service';
import { Database } from '../db/database';
import { clearancesAt, CoachContext, pickTeam, rosterOf } from './coach-context';
import { leagueRow, matchesWithoutResult, matchRef, nextMatchOf } from './matches';
import { dayText, timeText } from './text';

const started = () => new AppError('CONFLICT', 'This session has already started.');

export class PlanService {
  constructor(
    private readonly prisma: Database,
    private readonly context: CoachContext,
    private readonly notifier: NotifierService,
  ) {}

  async home(actor: Actor, teamId?: string): Promise<CoachHome> {
    const { db, club, coach, team, base, now, today } = await this.context.forTeam(actor, teamId);
    if (!team) {
      return {
        ...base,
        coach: coach.fullName,
        players: 0,
        onHold: [],
        nextSession: null,
        attendancePercent: null,
        nextMatch: null,
        toRecord: null,
        league: null,
      };
    }
    const roster = await rosterOf(db, team.id);
    const since = zonedToUtc(addDays(today, -6), '00:00', club.timezone);
    const [clearances, [nextSession], marks, next, missing, league] = await Promise.all([
      clearancesAt(
        db,
        roster.map((p) => p.memberId),
        now,
      ),
      nextSessions(db, [team.id], now, 1),
      db.attendance.findMany({
        where: {
          ...COUNTED,
          session: { teamId: team.id, deletedAt: null, startsAt: { gte: since } },
        },
        select: { status: true },
      }),
      nextMatchOf(db, team.id, now),
      matchesWithoutResult(db, team.id, now),
      leagueRow(db, team.id),
    ]);
    const nextMatch = next && matchRef(next);
    const [oldest] = missing;
    return {
      ...base,
      coach: coach.fullName,
      players: roster.length,
      onHold: roster.flatMap((player) => {
        const row = clearances.of(player.memberId);
        return row?.status === 'MEDICAL_HOLD'
          ? [
              {
                playerId: player.id,
                name: player.member.fullName,
                since: row.effectiveAt.toISOString(),
              },
            ]
          : [];
      }),
      nextSession: nextSession ?? null,
      attendancePercent: percentOf(
        marks.filter((mark) => mark.status === 'ATTENDED').length,
        marks.length,
      ),
      nextMatch,
      toRecord: oldest ? matchRef(oldest) : nextMatch,
      league,
    };
  }

  async plan(actor: Actor, teamId?: string, day?: string): Promise<CoachPlan> {
    const { db, club, team, base, today } = await this.context.forTeam(actor, teamId);
    const from = weekStart(day ?? today);
    const [sessions, players, own] = await Promise.all([
      sessionsBetween(db, team ? [team.id] : [], from, addDays(from, 6), club.timezone),
      team ? db.teamPlayer.count({ where: { teamId: team.id, leftOn: null } }) : 0,
      team && leagueOf(db, team.id),
    ]);
    const rivals = own
      ? await db.competitionEntry.findMany({
          where: { competitionId: own.competitionId, id: { not: own.id } },
          orderBy: { name: 'asc' },
        })
      : [];
    return {
      ...base,
      players,
      days: [0, 1, 2, 3, 4, 5, 6].map((index) => {
        const date = addDays(from, index);
        return {
          day: date,
          sessions: sessions.filter((s) => todayIn(club.timezone, new Date(s.startsAt)) === date),
        };
      }),
      opponents: rivals.map(({ id, name }) => ({ id, name })),
    };
  }

  /** One session, to look at or to change. */
  async session(actor: Actor, id: string): Promise<CoachSession> {
    const { db, teams, now, today } = await this.context.load(actor);
    const row = await db.session.findFirst({
      where: { id, teamId: { in: teams.map((team) => team.id) }, deletedAt: null },
    });
    const team = teams.find((entry) => entry.id === row?.teamId);
    if (!row || !team) throw new AppError('NOT_FOUND', 'This session was not found.');
    return {
      now: now.toISOString(),
      today,
      team,
      session: await sessionById(db, team.id, id),
      facilityId: row.facilityId,
      open: row.startsAt > now,
    };
  }

  /** Which of the club's places are free at one time. */
  async places(actor: Actor, { day, from, to, except }: PlacesQuery): Promise<Places> {
    const { db, club } = await this.context.load(actor);
    const during = {
      startsAt: { lt: zonedToUtc(day, to, club.timezone) },
      endsAt: { gt: zonedToUtc(day, from, club.timezone) },
    };
    const [places, sessions, repairs] = await Promise.all([
      db.facility.findMany({
        where: { isActive: true, kind: { not: 'CLUBHOUSE' } },
        orderBy: { name: 'asc' },
      }),
      db.session.findMany({
        where: { ...during, deletedAt: null, facilityId: { not: null }, id: { not: except } },
        select: { facilityId: true },
      }),
      db.maintenanceWindow.findMany({
        where: { ...during, cancelledAt: null, facilityId: { not: null } },
        select: { facilityId: true },
      }),
    ]);
    const has = (rows: { facilityId: string | null }[], id: string) =>
      rows.some((row) => row.facilityId === id);
    return {
      items: places.map(({ id, name }) => ({
        id,
        name,
        state: has(repairs, id) ? 'MAINTENANCE' : has(sessions, id) ? 'BOOKED' : 'FREE',
      })),
    };
  }

  addSession(actor: Actor, input: CreateSessionInput) {
    return this.saveSession(actor, null, input);
  }

  /** Until it starts. The kind of a match stays, because its fixture belongs to the league. */
  changeSession(actor: Actor, id: string, input: CreateSessionInput) {
    return this.saveSession(actor, id, input);
  }

  async cancelSession(actor: Actor, id: string): Promise<{ notified: number }> {
    const { team, session, open } = await this.session(actor, id);
    if (!open) throw started();
    const { clubId } = actor;
    const { db, club, now } = await this.context.load(actor);
    await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      await tx.session.update({
        where: { id, clubId },
        data: { cancelledAt: now, deletedAt: now },
      });
      await tx.match.updateMany({
        where: { clubId, sessionId: id, status: 'SCHEDULED' },
        data: { status: 'CANCELLED' },
      });
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: actor.userId,
          action: 'SESSION_CANCELLED',
          entity: 'session',
          entityId: id,
        },
      });
    });
    const roster = await rosterOf(db, team.id);
    const startsAt = new Date(session.startsAt);
    await this.tell(clubId, roster, {
      type: session.type === 'MATCH' ? 'MATCH' : 'TRAINING',
      title: `Cancelled: ${session.title}`,
      body: `${team.name}, ${dayText(startsAt, club.timezone)}, ${timeText(startsAt, club.timezone)}`,
    });
    return { notified: roster.length };
  }

  private async tell(
    clubId: string,
    roster: Awaited<ReturnType<typeof rosterOf>>,
    notice: { type: 'MATCH' | 'TRAINING'; title: string; body: string },
  ) {
    for (const { member } of roster) {
      if (!member.userId) continue;
      await this.notifier.send({ clubId, userId: member.userId, deepLink: '/schedule', ...notice });
    }
  }

  private async saveSession(
    actor: Actor,
    changed: string | null,
    input: CreateSessionInput,
  ): Promise<SessionAdded> {
    const { db, club, teams, now } = await this.context.load(actor);
    const team = pickTeam(teams, input.teamId);
    const { clubId } = actor;
    const teamId = input.teamId;
    const rest = input.type === 'REST';
    const zone = club.timezone;
    const startsAt = zonedToUtc(input.day, (!rest && input.from) || '00:00', zone);
    const endsAt = zonedToUtc(input.day, (!rest && input.to) || '23:59', zone);
    if (endsAt <= now) {
      throw new AppError('VALIDATION_FAILED', 'Choose a time that is still to come.', {
        day: 'Choose a time that is still to come.',
      });
    }

    const old = changed ? await this.session(actor, changed) : null;
    if (old) {
      if (!old.open) throw started();
      const { type } = old.session;
      if (old.team.id !== teamId || (type !== input.type && [type, input.type].includes('MATCH'))) {
        throw new AppError('CONFLICT', 'Add a new session for another team or for a match.');
      }
    }
    const facility =
      !rest && input.facilityId
        ? await db.facility.findFirst({ where: { id: input.facilityId, isActive: true } })
        : null;
    if (!rest && input.facilityId && !facility) {
      throw new AppError('VALIDATION_FAILED', 'Choose a place from the list.', {
        facilityId: 'unknown',
      });
    }
    const location = rest ? null : (facility?.name ?? input.location ?? null);

    const own = !old && input.type === 'MATCH' ? await leagueOf(db, teamId) : null;
    const opponent =
      own &&
      (await db.competitionEntry.findFirst({
        where: {
          AND: [{ id: input.opponentId }, { id: { not: own.id } }],
          competitionId: own.competitionId,
        },
      }));
    if (!old && input.type === 'MATCH' && !opponent) {
      throw new AppError('VALIDATION_FAILED', 'Choose an opponent from your league.', {
        opponentId: 'Choose an opponent from your league.',
      });
    }

    const id = await this.prisma.unscoped.$transaction(async (tx) => {
      // One at a time, so that two sessions can't take the same hour.
      await lockClub(tx, clubId);
      const clash = await tx.session.findFirst({
        where: {
          clubId,
          teamId,
          deletedAt: null,
          id: changed ? { not: changed } : undefined,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          // A rest day can be planned over, but not on top of another one.
          type: rest ? undefined : { not: 'REST' },
        },
      });
      if (clash) {
        throw new AppError(
          'CONFLICT',
          clash.type === 'REST'
            ? 'This is already a rest day.'
            : `The team already has “${clash.title}” at that time.`,
        );
      }
      if (facility) {
        const during = {
          clubId,
          facilityId: facility.id,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        };
        const [taken, repair] = await Promise.all([
          tx.session.findFirst({
            where: { ...during, deletedAt: null, id: changed ? { not: changed } : undefined },
          }),
          tx.maintenanceWindow.findFirst({ where: { ...during, cancelledAt: null } }),
        ]);
        if (taken || repair) {
          const message = `${facility.name} is ${repair ? 'closed for maintenance' : 'booked'} at that time.`;
          throw new AppError('CONFLICT', message, { facilityId: message });
        }
      }
      const data = {
        type: input.type,
        title: input.title,
        startsAt,
        endsAt,
        location,
        facilityId: facility?.id ?? null,
        summary:
          input.drills
            .slice(0, 3)
            .map(({ name }) => name)
            .join(', ') || null,
        drills: input.drills.map(({ name, minutes }) => ({
          name,
          ...(minutes && { sets: `${minutes} min` }),
        })),
        note: input.note || null,
      };
      const session = changed
        ? await tx.session.update({ where: { id: changed, clubId }, data })
        : await tx.session.create({ data: { ...data, clubId, teamId } });
      if (changed) {
        await tx.match.updateMany({
          where: { clubId, sessionId: changed, status: 'SCHEDULED' },
          data: { startsAt, location, venue: input.venue },
        });
      }
      // A training session replaces the rest that was planned for that day.
      if (!rest) {
        await tx.session.updateMany({
          where: {
            clubId,
            teamId,
            type: 'REST',
            deletedAt: null,
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
          },
          data: { deletedAt: now },
        });
      }
      if (own && opponent) {
        const last = await tx.match.aggregate({
          where: { clubId, teamId, competitionId: own.competitionId },
          _max: { round: true },
        });
        await tx.match.create({
          data: {
            clubId,
            teamId,
            competitionId: own.competitionId,
            opponentEntryId: opponent.id,
            sessionId: session.id,
            opponentName: opponent.name,
            round: (last._max.round ?? 0) + 1,
            startsAt,
            location,
            venue: input.venue ?? 'HOME',
          },
        });
      }
      return session.id;
    });

    const session = await sessionById(db, teamId, id);
    const roster = input.notify ? await rosterOf(db, teamId) : [];
    const when = rest
      ? dayText(startsAt, zone)
      : `${dayText(startsAt, zone)}, ${timeText(startsAt, zone)}, ${location}`;
    await this.tell(clubId, roster, {
      type: input.type === 'MATCH' ? 'MATCH' : 'TRAINING',
      title: `${changed ? 'Changed: ' : ''}${team?.name}: ${input.title}`,
      body: when,
    });
    return { session, notified: roster.length };
  }
}
