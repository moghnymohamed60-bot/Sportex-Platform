import {
  addDays,
  todayIn,
  weekStart,
  zonedToUtc,
  type CoachHome,
  type CoachPlan,
  type CreateSessionInput,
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

  async addSession(actor: Actor, input: CreateSessionInput): Promise<SessionAdded> {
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

    const own = input.type === 'MATCH' ? await leagueOf(db, teamId) : null;
    const opponent =
      own &&
      (await db.competitionEntry.findFirst({
        where: {
          AND: [{ id: input.opponentId }, { id: { not: own.id } }],
          competitionId: own.competitionId,
        },
      }));
    if (input.type === 'MATCH' && !opponent) {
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
      const session = await tx.session.create({
        data: {
          clubId,
          teamId,
          type: input.type,
          title: input.title,
          startsAt,
          endsAt,
          location: rest ? null : input.location,
          summary: input.drills.slice(0, 3).join(', ') || null,
          drills: input.drills.map((name) => ({ name })),
        },
      });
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
          data: { deletedAt: new Date() },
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
            location: input.location,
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
      : `${dayText(startsAt, zone)}, ${timeText(startsAt, zone)}, ${input.location}`;
    for (const { member } of roster) {
      if (!member.userId) continue;
      await this.notifier.send({
        clubId,
        userId: member.userId,
        type: input.type === 'MATCH' ? 'MATCH' : 'TRAINING',
        title: `${team?.name}: ${input.title}`,
        body: when,
        deepLink: '/schedule',
      });
    }
    return { session, notified: roster.length };
  }
}
