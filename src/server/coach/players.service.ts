import {
  addDays,
  ageOn,
  todayIn,
  zonedToUtc,
  type CoachPlayer,
  type CoachPlayers,
  type CoachSquad,
  type InjuryForm,
  type InjurySent,
  type PlayerRating,
  type PlayerRow,
  type PlayerStats,
  type RatedSession,
  type ReportInjuryInput,
  type SaveAnalyticsInput,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { lockClub } from '../db/numbering';
import type { PlayerStat } from '../../generated/mysql/client';
import { PLAYED } from '../matches/league';
import { isoDay } from '../member/member-context';
import { averageOf, averageRatingOf, COUNTED, percentOf } from '../member/player-numbers';
import { nextSessions } from '../member/sessions';
import { NotifierService } from '../notifications/notifier.service';
import type { ClubClient } from '../db/for-club';
import { Database } from '../db/database';
import { clearancesAt, CoachContext, rosterOf } from './coach-context';
import { leagueRow, matchRef, withOpponent } from './matches';
import { dayText } from './text';

const LAST_MATCHES = 5;
const NOT_A_PLAYED_MATCH = 'Only a match with a result has numbers.';

const statsOf = (row: PlayerStat): PlayerStats => ({
  minutes: row.minutes,
  points: row.points,
  rebounds: row.rebounds,
  assists: row.assists,
  steals: row.steals,
  turnovers: row.turnovers,
  fieldGoalsMade: row.fieldGoalsMade,
  fieldGoalsTried: row.fieldGoalsTried,
  threesMade: row.threesMade,
  threesTried: row.threesTried,
  freeThrowsMade: row.freeThrowsMade,
  freeThrowsTried: row.freeThrowsTried,
});
const ratingOf = ({ effort, skill, teamwork }: PlayerRating): PlayerRating => ({
  effort,
  skill,
  teamwork,
});
/** Three marks out of five as the percentage in the player's rating chart. */
export const ratingPercent = ({ effort, skill, teamwork }: PlayerRating) =>
  Math.round(((effort + skill + teamwork) / 15) * 100);

export class PlayersService {
  constructor(
    private readonly prisma: Database,
    private readonly context: CoachContext,
    private readonly notifier: NotifierService,
  ) {}

  async list(actor: Actor, teamId?: string): Promise<CoachPlayers> {
    const { db, team, base, now, today } = await this.context.forTeam(actor, teamId);
    return { ...base, players: team ? await this.rows(db, team.id, now, today) : [] };
  }

  /** The team at a glance: how it trains, plays and stands. */
  async squad(actor: Actor, teamId?: string): Promise<CoachSquad> {
    const { db, club, coach, team, base, now, today } = await this.context.forTeam(actor, teamId);
    const empty = {
      ...base,
      coach: coach.fullName,
      players: [],
      league: null,
      attendancePercent: null,
      averageRating: null,
      attendanceChange: null,
      sessions: 0,
      matches: 0,
      upNext: [],
    };
    if (!team) return empty;
    const month = `${today.slice(0, 7)}-01`;
    const last = `${addDays(month, -1).slice(0, 7)}-01`;
    const ofTeam = { teamId: team.id, deletedAt: null };
    const [players, league, marks, sessions, matches, upNext] = await Promise.all([
      this.rows(db, team.id, now, today),
      leagueRow(db, team.id),
      db.attendance.findMany({
        where: { ...COUNTED, session: ofTeam },
        select: { status: true, session: { select: { startsAt: true } } },
      }),
      db.session.count({ where: { ...ofTeam, type: { not: 'REST' }, endsAt: { lte: now } } }),
      db.match.count({ where: { teamId: team.id, ...PLAYED } }),
      nextSessions(db, [team.id], now, 3),
    ]);
    const percent = (rows: typeof marks) =>
      percentOf(rows.filter(({ status }) => status === 'ATTENDED').length, rows.length);
    const [thisMonth, lastMonth] = [month, last].map((wanted) =>
      percent(
        marks.filter(
          ({ session }) =>
            todayIn(club.timezone, session.startsAt).slice(0, 7) === wanted.slice(0, 7),
        ),
      ),
    );
    const rated = players.flatMap(({ averageRating }) => averageRating ?? []);
    return {
      ...empty,
      players,
      league,
      attendancePercent: percent(marks),
      averageRating: rated.length
        ? Math.round(rated.reduce((sum, value) => sum + value, 0) / rated.length)
        : null,
      attendanceChange:
        typeof thisMonth === 'number' && typeof lastMonth === 'number'
          ? thisMonth - lastMonth
          : null,
      sessions,
      matches,
      upNext,
    };
  }

  private async rows(
    db: ClubClient,
    teamId: string,
    now: Date,
    today: string,
  ): Promise<PlayerRow[]> {
    const roster = await rosterOf(db, teamId);
    const [clearances, stats, marks] = await Promise.all([
      clearancesAt(
        db,
        roster.map((p) => p.memberId),
        now,
      ),
      db.playerStat.findMany({
        where: { playerId: { in: roster.map((p) => p.id) }, match: PLAYED },
        select: { playerId: true, points: true, assists: true, ratingPercent: true },
        orderBy: { match: { startsAt: 'desc' } },
      }),
      db.attendance.groupBy({
        by: ['playerId', 'status'],
        where: { playerId: { in: roster.map((p) => p.id) }, ...COUNTED },
        _count: true,
      }),
    ]);
    return roster.map((player) => {
      const own = marks.filter((mark) => mark.playerId === player.id);
      const played = stats.filter((row) => row.playerId === player.id);
      const sum = (name: 'points' | 'assists') =>
        played.reduce((total, row) => total + row[name], 0);
      return {
        id: player.id,
        name: player.member.fullName,
        shirtNo: player.shirtNo,
        position: player.position,
        status: clearances.onHold(player.memberId) ? 'MEDICAL_HOLD' : 'CLEARED',
        attendancePercent: percentOf(
          own.find((mark) => mark.status === 'ATTENDED')?._count ?? 0,
          own.reduce((total, mark) => total + mark._count, 0),
        ),
        age: ageOn(today, isoDay(player.member.birthDate)),
        matches: played.length,
        points: sum('points'),
        assists: sum('assists'),
        averageRating: averageOf(played.flatMap((row) => row.ratingPercent ?? [])),
      };
    });
  }

  async get(actor: Actor, id: string): Promise<CoachPlayer> {
    const { db, club, player, team, now, today } = await this.context.player(actor, id);
    const ofPlayer = { playerId: player.id };
    const [clearances, marks, ratings, comment, rateable] = await Promise.all([
      clearancesAt(db, [player.memberId], now),
      db.attendance.findMany({ where: { ...ofPlayer, ...COUNTED }, select: { status: true } }),
      averageRatingOf(db, player.id),
      db.coachComment.findFirst({ where: ofPlayer, orderBy: { createdAt: 'desc' } }),
      this.rateable(db, player, zonedToUtc(today, '00:00', club.timezone), now),
    ]);
    const clearance = clearances.of(player.memberId);
    const attended = marks.filter((mark) => mark.status === 'ATTENDED').length;
    return {
      now: now.toISOString(),
      today,
      team,
      id: player.id,
      name: player.member.fullName,
      shirtNo: player.shirtNo,
      position: player.position,
      attendancePercent: percentOf(attended, marks.length),
      averageRating: ratings,
      sessions: attended,
      health: {
        status: clearance?.status ?? 'CLEARED',
        since: clearance?.effectiveAt.toISOString() ?? null,
        doctor: clearance?.doctor?.fullName ?? null,
      },
      rateable,
      lastComment: comment && {
        body: comment.body,
        createdAt: comment.createdAt.toISOString(),
      },
    };
  }

  /** The last matches, newest first, then the sessions that began today. */
  private async rateable(
    db: ClubClient,
    player: { id: string; teamId: string },
    startOfDay: Date,
    now: Date,
  ): Promise<RatedSession[]> {
    const { id: playerId, teamId } = player;
    const [matches, sessions] = await Promise.all([
      db.match.findMany({
        where: { teamId, ...PLAYED, sessionId: { not: null } },
        include: { ...withOpponent, playerStats: { where: { playerId } } },
        orderBy: { startsAt: 'desc' },
        take: LAST_MATCHES,
      }),
      db.session.findMany({
        where: {
          teamId,
          deletedAt: null,
          type: { in: ['COURT', 'GYM'] },
          startsAt: { gte: startOfDay, lt: new Date(startOfDay.getTime() + 24 * 3_600_000) },
        },
        orderBy: { startsAt: 'asc' },
      }),
    ]);
    const began = sessions.filter((session) => session.startsAt <= now);
    const ratings = await db.playerRating.findMany({
      where: {
        playerId,
        sessionId: {
          in: [...matches.map((m) => m.sessionId as string), ...began.map((s) => s.id)],
        },
      },
    });
    const ratingIn = (sessionId: string) => {
      const row = ratings.find((rating) => rating.sessionId === sessionId);
      return row ? ratingOf(row) : null;
    };
    return [
      ...matches.map((match) => ({
        sessionId: match.sessionId as string,
        title: match.opponentName,
        startsAt: match.startsAt.toISOString(),
        match: {
          ...matchRef(match),
          scoreFor: match.scoreFor as number,
          scoreAgainst: match.scoreAgainst as number,
        },
        stats: enteredStats(match.playerStats[0]),
        rating: ratingIn(match.sessionId as string),
      })),
      ...began.map((session) => ({
        sessionId: session.id,
        title: session.title,
        startsAt: session.startsAt.toISOString(),
        match: null,
        stats: null,
        rating: ratingIn(session.id),
      })),
    ];
  }

  async saveAnalytics(actor: Actor, id: string, input: SaveAnalyticsInput): Promise<CoachPlayer> {
    const { db, club, coach, player, now } = await this.context.player(actor, id);
    const { clubId } = actor;
    const { sessionId, stats, rating, comment } = input;
    const session = await db.session.findFirst({
      where: { id: sessionId, teamId: player.teamId, deletedAt: null, type: { not: 'REST' } },
      include: { match: true },
    });
    if (!session) throw new AppError('NOT_FOUND', 'This session was not found.');
    const match = session.match?.status === 'PLAYED' ? session.match : null;
    if (stats && !match) throw new AppError('CONFLICT', NOT_A_PLAYED_MATCH);
    if (rating && !match && session.startsAt > now) {
      throw new AppError('CONFLICT', 'You can rate a session once it has begun.');
    }

    await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const key = { matchId: match?.id ?? '', playerId: player.id };
      if (stats && match) {
        // The scorers of the match and the player's points are the same number.
        const others = await tx.matchScorer.aggregate({
          where: { clubId, matchId: match.id, playerId: { not: player.id } },
          _sum: { points: true },
        });
        const left = (match.scoreFor ?? 0) - (others._sum.points ?? 0);
        if (stats.points > left) {
          const message = `The team scored ${match.scoreFor}, so at most ${left} points are left for this player.`;
          throw new AppError('VALIDATION_FAILED', message, { 'stats.points': message });
        }
        await tx.playerStat.upsert({
          where: { matchId_playerId: key },
          create: { clubId, ...key, ...stats },
          update: stats,
        });
        if (stats.points > 0) {
          await tx.matchScorer.upsert({
            where: { matchId_playerId: key },
            create: { clubId, ...key, points: stats.points },
            update: { points: stats.points },
          });
        } else await tx.matchScorer.deleteMany({ where: { clubId, ...key } });
      }
      if (rating) {
        const ratingKey = { sessionId, playerId: player.id };
        const old = await tx.playerRating.findUnique({
          where: { sessionId_playerId: ratingKey },
        });
        await tx.playerRating.upsert({
          where: { sessionId_playerId: ratingKey },
          create: { clubId, ...ratingKey, ...rating, ratedById: coach.id },
          update: { ...rating, ratedById: coach.id },
        });
        const changed = !old || ratingPercent(old) !== ratingPercent(rating);
        if (match && changed) {
          await tx.playerStat.upsert({
            where: { matchId_playerId: key },
            create: { clubId, ...key, ratingPercent: ratingPercent(rating) },
            update: { ratingPercent: ratingPercent(rating) },
          });
        }
      }
      if (comment) {
        await tx.coachComment.create({
          data: { clubId, playerId: player.id, coachId: coach.id, body: comment, createdAt: now },
        });
      }
    });

    const { userId } = player.member;
    if (userId) {
      const about = match ? `the match vs ${match.opponentName}` : session.title;
      await this.notifier.send({
        clubId,
        userId,
        type: comment ? 'COACH_COMMENT' : match ? 'MATCH' : 'TRAINING',
        title: comment ? `${coach.fullName} left you feedback` : 'Your coach updated your numbers',
        body: `About ${about}, ${dayText(session.startsAt, club.timezone)}`,
        deepLink: '/dashboard',
      });
    }
    return this.get(actor, id);
  }

  async injuryForm(actor: Actor, id: string): Promise<InjuryForm> {
    const { db, club, player, now, today } = await this.context.player(actor, id);
    const [clearances, doctor, sessions] = await Promise.all([
      clearancesAt(db, [player.memberId], now),
      doctorsOf(db).then(([first]) => first),
      db.session.findMany({
        where: {
          teamId: player.teamId,
          deletedAt: null,
          type: { not: 'REST' },
          startsAt: { gte: zonedToUtc(addDays(today, -7), '00:00', club.timezone), lte: now },
        },
        orderBy: { startsAt: 'desc' },
      }),
    ]);
    const current = sessions.find((session) => session.endsAt >= now);
    return {
      now: now.toISOString(),
      today,
      player: { id: player.id, name: player.member.fullName, shirtNo: player.shirtNo },
      status: clearances.onHold(player.memberId) ? 'MEDICAL_HOLD' : 'CLEARED',
      doctor: doctor?.fullName ?? null,
      moments: [
        { sessionId: current?.id ?? null, title: current?.title ?? null, at: now.toISOString() },
        ...sessions
          .filter((session) => session !== current)
          .map((session) => ({
            sessionId: session.id,
            title: session.title,
            at: session.startsAt.toISOString(),
          })),
      ],
    };
  }

  /** Creates the report for the doctor. Nothing the coach wrote can be read back here. */
  async reportInjury(actor: Actor, id: string, input: ReportInjuryInput): Promise<InjurySent> {
    const { db, coach, player, now } = await this.context.player(actor, id);
    const { clubId } = actor;
    const happenedAt = input.happenedAt ? new Date(input.happenedAt) : now;
    const oldest = now.getTime() - 31 * 24 * 3_600_000;
    if (happenedAt.getTime() > now.getTime() + 60_000 || happenedAt.getTime() < oldest) {
      throw new AppError('VALIDATION_FAILED', 'Choose when the injury happened.', {
        happenedAt: 'Choose when the injury happened.',
      });
    }
    if (
      input.sessionId &&
      !(await db.session.findFirst({ where: { id: input.sessionId, teamId: player.teamId } }))
    ) {
      throw new AppError('NOT_FOUND', 'This session was not found.');
    }
    const doctors = await doctorsOf(db);
    const [doctor] = doctors;
    if (!doctor) throw new AppError('CONFLICT', 'The club has no doctor to send this to.');

    await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const latest = await tx.clearance.findFirst({
        where: { clubId, memberId: player.memberId },
        orderBy: [{ effectiveAt: 'desc' }, { id: 'desc' }],
      });
      if (latest?.status === 'MEDICAL_HOLD') {
        throw new AppError('CONFLICT', 'This player is already on medical hold.');
      }
      const report = await tx.injuryReport.create({
        data: {
          clubId,
          playerId: player.id,
          coachId: coach.id,
          sessionId: input.sessionId,
          bodyArea: input.bodyArea,
          side: input.side,
          painLevel: input.painLevel,
          description: input.description,
          happenedAt,
          createdAt: now,
        },
      });
      if (input.stopTraining) {
        await tx.clearance.create({
          data: {
            clubId,
            memberId: player.memberId,
            doctorId: doctor.id,
            injuryReportId: report.id,
            status: 'MEDICAL_HOLD',
            effectiveAt: now,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          clubId,
          actorId: actor.userId,
          action: 'INJURY_REPORTED',
          entity: 'injury_report',
          entityId: report.id,
        },
      });
    });

    // The notices name nobody's injury: they can show on a locked phone.
    for (const { userId } of doctors) {
      await this.notifier.send({
        clubId,
        userId,
        type: 'MEDICAL',
        title: 'New injury report',
        body: `${coach.fullName} sent a report about ${player.member.fullName}`,
      });
    }
    if (player.member.userId) {
      await this.notifier.send({
        clubId,
        userId: player.member.userId,
        type: 'MEDICAL',
        title: input.stopTraining ? 'You are on medical hold' : 'Your coach told the doctor',
        body: input.stopTraining
          ? `No training until ${doctor.fullName} clears you`
          : `${doctor.fullName} will look at the report`,
        deepLink: '/recovery',
      });
    }
    return {
      sentAt: now.toISOString(),
      doctor: doctor.fullName,
      status: input.stopTraining ? 'MEDICAL_HOLD' : 'CLEARED',
    };
  }
}

/** A match that was only rated also has a row, with nothing but zeros. */
function enteredStats(row: Parameters<typeof statsOf>[0] | undefined) {
  const stats = row && statsOf(row);
  return stats && Object.values(stats).some((value) => value > 0) ? stats : null;
}

const doctorsOf = (db: ClubClient) =>
  db.staff.findMany({
    where: { role: 'DOCTOR', deletedAt: null },
    select: { id: true, userId: true, fullName: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
