import {
  addDays,
  zonedToUtc,
  type AttendanceSaved,
  type CoachAttendance,
  type SaveAttendanceInput,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { lockClub } from '../db/numbering';
import type { AttendanceStatus, Session } from '../../generated/mysql/client';
import { NotifierService } from '../notifications/notifier.service';
import { Database } from '../db/database';
import { clearancesAt, CoachContext, rosterOf } from './coach-context';
import { dayText } from './text';

const DAYS_BACK = 14;

const ref = ({ id, title, startsAt }: Session) => ({
  id,
  title,
  startsAt: startsAt.toISOString(),
});

export class AttendanceService {
  constructor(
    private readonly prisma: Database,
    private readonly context: CoachContext,
    private readonly notifier: NotifierService,
  ) {}

  async sheet(actor: Actor, teamId?: string, sessionId?: string): Promise<CoachAttendance> {
    const { db, club, team, base, now, today } = await this.context.forTeam(actor, teamId);
    if (!team) return { ...base, sessions: [], session: null, players: [] };
    const sessions = await db.session.findMany({
      where: {
        teamId: team.id,
        deletedAt: null,
        type: { not: 'REST' },
        startsAt: {
          gte: zonedToUtc(addDays(today, -DAYS_BACK), '00:00', club.timezone),
          lt: zonedToUtc(addDays(today, 1), '00:00', club.timezone),
        },
      },
      orderBy: { startsAt: 'desc' },
    });
    // Without a choice: today's session that is on or comes next, or else the last one.
    const session = sessionId
      ? sessions.find((s) => s.id === sessionId)
      : (sessions.findLast((s) => s.endsAt > now) ?? sessions[0]);
    if (sessionId && !session) throw new AppError('NOT_FOUND', 'This session was not found.');
    const base2 = { ...base, sessions: sessions.map(ref) };
    if (!session) return { ...base2, session: null, players: [] };

    const roster = await rosterOf(db, team.id);
    const [clearances, marks] = await Promise.all([
      clearancesAt(
        db,
        roster.map((p) => p.memberId),
        session.startsAt,
      ),
      db.attendance.findMany({ where: { sessionId: session.id } }),
    ]);
    const saved = new Map(marks.map((mark) => [mark.playerId, mark.status]));
    return {
      ...base2,
      session: ref(session),
      players: roster.map((player) => {
        const mark = saved.get(player.id);
        return {
          id: player.id,
          name: player.member.fullName,
          shirtNo: player.shirtNo,
          excused: clearances.onHold(player.memberId),
          mark: !mark || mark === 'EXCUSED_MEDICAL' ? null : mark,
        };
      }),
    };
  }

  async save(
    actor: Actor,
    sessionId: string,
    { marks }: SaveAttendanceInput,
  ): Promise<AttendanceSaved> {
    const { db, club, coach, teams, today } = await this.context.load(actor);
    const { clubId } = actor;
    const session = await db.session.findFirst({
      where: {
        id: sessionId,
        teamId: { in: teams.map((team) => team.id) },
        deletedAt: null,
        type: { not: 'REST' },
      },
    });
    if (!session) throw new AppError('NOT_FOUND', 'This session was not found.');
    if (session.startsAt >= zonedToUtc(addDays(today, 1), '00:00', club.timezone)) {
      throw new AppError('CONFLICT', 'You can take attendance on the day of the session.');
    }

    const roster = await rosterOf(db, session.teamId);
    const clearances = await clearancesAt(
      db,
      roster.map((p) => p.memberId),
      session.startsAt,
    );
    const before = new Map(
      (await db.attendance.findMany({ where: { sessionId } })).map((m) => [m.playerId, m.status]),
    );
    const marked = new Map(marks.map((mark) => [mark.playerId, mark]));
    const known = new Set(roster.map((player) => player.id));
    if (marked.size < marks.length || marks.some((mark) => !known.has(mark.playerId))) {
      throw new AppError('VALIDATION_FAILED', 'The list does not match your team.');
    }
    const rows = roster.map((player) => {
      const onHold = clearances.onHold(player.memberId);
      const mark = marked.get(player.id);
      if (!mark && !onHold) throw new AppError('VALIDATION_FAILED', 'Mark every player first.');
      // A mark against the doctor's hold needs a reason once. Without one the player is excused.
      const known = mark && before.get(player.id) === mark.status;
      const status: AttendanceStatus =
        mark && (!onHold || mark.reason || known) ? mark.status : 'EXCUSED_MEDICAL';
      const override = onHold && status !== 'EXCUSED_MEDICAL' && !known ? mark?.reason : undefined;
      return { player, status, override };
    });

    await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      await tx.attendance.deleteMany({
        where: { clubId, sessionId, playerId: { in: [...known] } },
      });
      await tx.attendance.createMany({
        data: rows.map(({ player, status }) => ({
          clubId,
          sessionId,
          playerId: player.id,
          status,
        })),
      });
      for (const { player, status, override } of rows) {
        if (!override) continue;
        await tx.auditLog.create({
          data: {
            clubId,
            actorId: actor.userId,
            action: 'MEDICAL_EXCUSE_OVERRIDDEN',
            entity: 'session',
            entityId: sessionId,
            detail: { playerId: player.id, status, reason: override },
          },
        });
      }
    });

    const trained = rows.filter(({ status, override }) => override && status === 'ATTENDED');
    if (trained.length) {
      // The doctor who set the hold has to know that the player trained.
      const doctors = await db.staff.findMany({ where: { role: 'DOCTOR', deletedAt: null } });
      for (const { player, override } of trained) {
        for (const { userId } of doctors) {
          await this.notifier.send({
            clubId,
            userId,
            type: 'MEDICAL',
            title: `${player.member.fullName} trained on medical hold`,
            body: `${coach.fullName}, ${dayText(session.startsAt, club.timezone)}: ${override}`,
            deepLink: '/doctor',
          });
        }
      }
    }

    for (const { player, status } of rows) {
      // Saving the same list again does not send a second notice.
      if (status !== 'ABSENT' || before.get(player.id) === 'ABSENT' || !player.member.userId)
        continue;
      await this.notifier.send({
        clubId,
        userId: player.member.userId,
        type: 'TRAINING',
        title: 'You were marked absent',
        body: `${session.title}, ${dayText(session.startsAt, club.timezone)}. Talk to your coach if this is wrong.`,
        deepLink: '/dashboard',
      });
    }
    const count = (wanted: AttendanceStatus) =>
      rows.filter(({ status }) => status === wanted).length;
    return {
      session: ref(session),
      attended: count('ATTENDED'),
      absent: count('ABSENT'),
      excused: count('EXCUSED_MEDICAL'),
    };
  }
}
