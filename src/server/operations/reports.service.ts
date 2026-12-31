import {
  addDays,
  injurySummarySchema,
  operationsSchema,
  shortTeamName,
  todayIn,
  zonedToUtc,
  type InjuryReportPage,
  type InjurySummary,
  type InjurySummaryQuery,
  type AdminReport,
  type AdminReports,
  type Operations,
  type OperationsQuery,
  type SaveReportInput,
  type SendInjurySummaryInput,
} from '@/shared';
import type { Prisma } from '../../generated/mysql/client';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { clearancesAt } from '../coach/coach-context';
import { Database } from '../db/database';
import { AppError } from '../errors';
import { isoDay } from '../member/member-context';
import { COUNTED } from '../member/player-numbers';
import { NotifierService } from '../notifications/notifier.service';

const utcDay = (day: string) => new Date(`${day}T00:00:00Z`);

const SENT = { sentAt: { not: null } };

const headOf = (
  row: Prisma.ReportGetPayload<{ include: { createdBy: { include: { staff: true } } } }>,
) => ({
  id: row.id,
  startsOn: isoDay(row.startsOn),
  endsOn: isoDay(row.endsOn),
  sentAt: (row.sentAt as Date).toISOString(),
  by: row.createdBy.staff?.fullName ?? '',
  scope:
    row.kind === 'INJURY_SUMMARY'
      ? injurySummarySchema.parse(row.figures).scope
      : operationsSchema.parse(row.figures).sport,
});

/** Totals for the club's office. */
export class ReportsService {
  constructor(
    private readonly prisma: Database,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  /** The doctor's preview. Without dates it covers the season so far. */
  async injuries(actor: Actor, query: InjurySummaryQuery): Promise<InjuryReportPage> {
    const { db, club, today } = await this.load(actor);
    const year = Number(today.slice(0, 4)) - (today.slice(5) < '09-01' ? 1 : 0);
    const from = query.from ?? `${year}-09-01`;
    const to = query.to && query.to >= from ? query.to : today < from ? from : today;
    const [teams, summary, sent] = await Promise.all([
      this.teams(actor.clubId),
      this.summary(actor.clubId, club.timezone, { from, to, team: query.team }),
      db.report.findMany({
        where: { kind: 'INJURY_SUMMARY', sentAt: { not: null } },
        include: { createdBy: { include: { staff: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 10,
      }),
    ]);
    return {
      ...summary,
      today,
      from,
      to,
      teams: teams.map(({ id, name }) => ({ id, name })),
      sent: sent.map(headOf),
    };
  }

  /** Keeps the figures as they are now and tells the office. */
  async sendInjuries(actor: Actor, { from, to, team }: SendInjurySummaryInput) {
    const { club, now } = await this.load(actor);
    const { clubId, userId } = actor;
    const figures = await this.summary(clubId, club.timezone, { from, to, team });
    const { id } = await this.prisma.unscoped.report.create({
      data: {
        clubId,
        createdById: userId,
        kind: 'INJURY_SUMMARY',
        startsOn: utcDay(from),
        endsOn: utcDay(to),
        figures,
        sentAt: now,
        createdAt: now,
      },
    });
    await this.notifier.sendToAdmins({
      clubId,
      type: 'MEDICAL',
      title: 'New injury summary',
      body: `${figures.scope ?? 'All teams'}, totals only`,
      deepLink: `/admin/reports/${id}`,
    });
    return { id };
  }

  /** The office's own page. Without dates it covers this month so far. */
  async operations(actor: Actor, query: OperationsQuery): Promise<AdminReports> {
    const { db, today } = await this.load(actor);
    const from = query.from ?? `${today.slice(0, 7)}-01`;
    const to = query.to && query.to >= from ? query.to : today < from ? from : today;
    const [sports, preview, rows, opened] = await Promise.all([
      db.sport.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      this.figures(actor, { from, to, sport: query.sport }),
      db.report.findMany({
        where: SENT,
        include: { createdBy: { include: { staff: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 30,
      }),
      this.opened(actor.clubId),
    ]);
    return {
      today,
      from,
      to,
      sports: sports.map(({ id, name }) => ({ id, name })),
      preview,
      reports: rows.map((row) => ({
        ...headOf(row),
        kind: row.kind,
        opened: row.kind === 'CLUB_OPERATIONS' || opened.has(row.id),
      })),
    };
  }

  /** Keeps the figures as they are now, without the parts that were not asked for. */
  async saveOperations(actor: Actor, input: SaveReportInput): Promise<{ id: string }> {
    const { now } = await this.load(actor);
    const all = await this.figures(actor, input);
    const has = (part: (typeof input.parts)[number]) => input.parts.includes(part);
    const figures: Operations = {
      sport: all.sport,
      members: has('MEMBERS') ? all.members : null,
      revenue: has('REVENUE') ? all.revenue : null,
      attendance: has('ATTENDANCE') ? all.attendance : null,
      visitors: has('VISITORS') ? all.visitors : null,
    };
    const { id } = await this.prisma.unscoped.report.create({
      data: {
        clubId: actor.clubId,
        createdById: actor.userId,
        kind: 'CLUB_OPERATIONS',
        startsOn: utcDay(input.from),
        endsOn: utcDay(input.to),
        figures,
        sentAt: now,
        createdAt: now,
      },
    });
    return { id };
  }

  async report(actor: Actor, id: string): Promise<AdminReport> {
    const { db } = await this.load(actor);
    const row = await db.report.findFirst({
      where: { id, ...SENT },
      include: { createdBy: { include: { staff: true } } },
    });
    if (!row) throw new AppError('NOT_FOUND', 'This report does not exist.');
    if (row.kind === 'INJURY_SUMMARY' && !(await this.opened(actor.clubId)).has(id)) {
      await this.prisma.unscoped.auditLog.create({
        data: {
          clubId: actor.clubId,
          actorId: actor.userId,
          action: 'REPORT_OPENED',
          entity: 'report',
          entityId: id,
        },
      });
    }
    return {
      ...headOf(row),
      kind: row.kind,
      operations: row.kind === 'CLUB_OPERATIONS' ? operationsSchema.parse(row.figures) : null,
      injuries: row.kind === 'INJURY_SUMMARY' ? injurySummarySchema.parse(row.figures) : null,
    };
  }

  /** Injury summaries that nobody in the office has read. */
  async unread(clubId: string) {
    const [rows, opened] = await Promise.all([
      this.prisma.forClub(clubId).report.findMany({
        where: { kind: 'INJURY_SUMMARY', ...SENT },
        include: { createdBy: { include: { staff: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.opened(clubId),
    ]);
    return rows.filter(({ id }) => !opened.has(id)).map(headOf);
  }

  private async opened(clubId: string) {
    const rows = await this.prisma.forClub(clubId).auditLog.findMany({
      where: { action: 'REPORT_OPENED', entity: 'report' },
      select: { entityId: true },
    });
    return new Set(rows.map(({ entityId }) => entityId));
  }

  private async figures(
    actor: Actor,
    { from, to, sport }: { from: string; to: string; sport?: string },
  ): Promise<Operations> {
    const { db, club, today } = await this.load(actor);
    const period = {
      gte: zonedToUtc(from, '00:00', club.timezone),
      lt: zonedToUtc(addDays(to, 1), '00:00', club.timezone),
    };
    const day = utcDay(today);
    const chosen = sport ? await db.sport.findFirst({ where: { id: sport } }) : null;
    if (sport && !chosen) throw new AppError('NOT_FOUND', 'This sport does not exist.');
    const ofTeam = {
      deletedAt: null,
      startsAt: period,
      ...(sport && { team: { sportId: sport } }),
    };
    const [joined, active, paid, refunds, sessions, attended, total, entries] = await Promise.all([
      db.member.count({
        where: { deletedAt: null, memberSince: { gte: utcDay(from), lte: utcDay(to) } },
      }),
      db.member.count({
        where: {
          deletedAt: null,
          memberships: {
            some: { status: 'ACTIVE', startsOn: { lte: day }, endsOn: { gte: day } },
          },
        },
      }),
      db.payment.findMany({
        where: { status: 'SUCCEEDED', paidAt: period },
        select: { purpose: true, amountPiastres: true },
      }),
      db.refund.findMany({
        where: { status: { not: 'FAILED' }, createdAt: period },
        select: { amountPiastres: true, payment: { select: { purpose: true } } },
      }),
      db.session.count({ where: { ...ofTeam, attendances: { some: {} } } }),
      db.attendance.count({ where: { status: 'ATTENDED', session: ofTeam } }),
      db.attendance.count({ where: { ...COUNTED, session: ofTeam } }),
      db.auditLog.findMany({
        where: {
          entity: 'visitor_invite',
          action: { in: ['VISITOR_ENTERED', 'VISITOR_DENIED'] },
          createdAt: period,
        },
        select: { action: true },
      }),
    ]);
    const money = new Map<(typeof paid)[number]['purpose'], number>();
    const add = (purpose: (typeof paid)[number]['purpose'], piastres: number) =>
      money.set(purpose, (money.get(purpose) ?? 0) + piastres);
    for (const { purpose, amountPiastres } of paid) add(purpose, amountPiastres);
    for (const { payment, amountPiastres } of refunds) add(payment.purpose, -amountPiastres);
    const admitted = entries.filter(({ action }) => action === 'VISITOR_ENTERED').length;
    return {
      sport: chosen?.name ?? null,
      members: { joined, active },
      revenue: [...money]
        .map(([purpose, piastres]) => ({ purpose, piastres }))
        .sort((a, b) => b.piastres - a.piastres),
      attendance: { sessions, attended, total },
      visitors: { admitted, denied: entries.length - admitted },
    };
  }

  private async teams(clubId: string) {
    const rows = await this.prisma.forClub(clubId).team.findMany({
      where: { deletedAt: null, teamPlayers: { some: { leftOn: null } } },
      include: { sport: true, teamPlayers: { where: { leftOn: null } } },
      orderBy: [{ sport: { name: 'asc' } }, { name: 'asc' }],
    });
    return rows.map(({ id, sport, name, teamPlayers }) => ({
      id,
      name: `${sport.name} ${shortTeamName(name)}`,
      players: teamPlayers.map(({ memberId }) => memberId),
    }));
  }

  private async summary(
    clubId: string,
    timeZone: string,
    { from, to, team }: { from: string; to: string; team?: string },
  ): Promise<InjurySummary> {
    const db = this.prisma.forClub(clubId);
    const all = await this.teams(clubId);
    const teams = team ? all.filter(({ id }) => id === team) : all;
    if (team && !teams.length) throw new AppError('NOT_FOUND', 'This team has no players.');
    const period = {
      gte: zonedToUtc(from, '00:00', timeZone),
      lt: zonedToUtc(addDays(to, 1), '00:00', timeZone),
    };
    const [reports, cases, clearances] = await Promise.all([
      db.injuryReport.findMany({
        where: { happenedAt: period, player: { teamId: { in: teams.map(({ id }) => id) } } },
        select: { status: true, player: { select: { teamId: true } } },
      }),
      // Cases that the doctor opened without a report from a coach.
      db.medicalCase.findMany({
        where: { injuryReportId: null, createdAt: period },
        select: { status: true, memberId: true },
      }),
      clearancesAt(
        db,
        teams.flatMap(({ players }) => players),
        this.clock.now(),
      ),
    ]);
    return {
      scope: team ? (teams[0]?.name ?? null) : null,
      rows: teams.map(({ id, name, players }) => {
        const states = [
          ...reports.filter(({ player }) => player.teamId === id),
          ...cases.filter(({ memberId }) => players.includes(memberId)),
        ].map(({ status }) => status);
        const recovered = states.filter((status) => status === 'CLOSED').length;
        const fit = players.filter((memberId) => !clearances.onHold(memberId)).length;
        return {
          team: name,
          injuries: states.length,
          recovered,
          open: states.length - recovered,
          availability: players.length ? Math.round((fit / players.length) * 100) : 100,
        };
      }),
    };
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
