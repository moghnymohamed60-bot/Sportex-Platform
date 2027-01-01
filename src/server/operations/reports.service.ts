import {
  addDays,
  comparedWith,
  daysBefore,
  daysBetween,
  periodFrom,
  injurySummarySchema,
  isOtherDays,
  onlyParts,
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

/** The days a report is about, and the days it is compared with. */
function spanOf(query: OperationsQuery, today: string) {
  const { from: start, to: end } = query;
  if (isOtherDays(query)) {
    const from = start ?? `${today.slice(0, 7)}-01`;
    const to = end && end >= from ? end : today < from ? from : today;
    return { from, to, earlier: daysBefore({ from, to }) };
  }
  const period = periodFrom(query, today);
  const { until, previous } = comparedWith(period, today);
  return { from: period.from, to: until, earlier: previous };
}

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
    const { from, to, earlier } = spanOf(query, today);
    const [sports, preview, before, rows, opened] = await Promise.all([
      db.sport.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      this.figures(actor, { from, to, sport: query.sport }),
      this.figures(actor, { ...earlier, sport: query.sport }),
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
      before: { ...before, ...earlier },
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
    const figures = onlyParts(all, input.parts);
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
    const registrations = { createdAt: period, team: { is: { ...(sport && { sportId: sport }) } } };
    const more = Promise.all([
      db.membership.count({
        where: { status: { in: ['ACTIVE', 'EXPIRED'] }, renewal: { completedAt: period } },
      }),
      db.membershipSwitchRequest.count({ where: { status: 'APPROVED', reviewedAt: period } }),
      db.court.findMany({
        where: { deletedAt: null },
        include: { courtOpeningHours: true },
        orderBy: { name: 'asc' },
      }),
      db.booking.findMany({
        where: { status: { in: ['CONFIRMED', 'CANCELLED'] }, startsAt: period },
        select: { courtId: true, status: true, startsAt: true, endsAt: true },
      }),
      db.sport.findMany({
        where: { isActive: true, ...(sport && { id: sport }) },
        orderBy: { name: 'asc' },
      }),
      db.teamRegistration.findMany({
        where: registrations,
        select: { status: true, team: { select: { sportId: true } } },
      }),
      db.teamPlayer.findMany({
        where: { joinedOn: { lte: utcDay(to) }, ...(sport && { team: { sportId: sport } }) },
        select: { joinedOn: true, leftOn: true, team: { select: { sportId: true } } },
      }),
      db.tripBooking.findMany({
        where: { createdAt: period, status: { in: ['CONFIRMED', 'CANCELLED'] } },
        select: {
          status: true,
          people: true,
          trip: { select: { id: true, title: true, startsAt: true, capacity: true } },
        },
      }),
      db.tripPassenger.groupBy({
        by: ['seatOnTripId'],
        where: { seatOnTripId: { not: null } },
        _count: true,
      }),
      db.match.count({
        where: {
          status: 'PLAYED',
          startsAt: period,
          ...(sport && { team: { sportId: sport } }),
        },
      }),
      db.visitorInvite.count({ where: { createdAt: period } }),
      db.equipmentRequest.findMany({ where: { createdAt: period }, select: { status: true } }),
    ]);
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
    const [
      renewed,
      switched,
      courts,
      games,
      sports,
      asked,
      players,
      seats,
      taken,
      matches,
      invited,
      equipment,
    ] = await more;
    const weekdays = Array.from({ length: 7 }, (_, weekday) => {
      const first = (weekday - new Date(`${from}T00:00:00Z`).getUTCDay() + 7) % 7;
      const rest = daysBetween(from, to) - first;
      return rest < 0 ? 0 : Math.floor(rest / 7) + 1;
    });
    const trips = new Map(seats.map(({ trip }) => [trip.id, trip]));
    const admitted = entries.filter(({ action }) => action === 'VISITOR_ENTERED').length;
    return {
      sport: chosen?.name ?? null,
      members: { joined, active, renewed, switched },
      revenue: [...money]
        .map(([purpose, piastres]) => ({ purpose, piastres }))
        .sort((a, b) => b.piastres - a.piastres),
      attendance: { sessions, attended, total, matches },
      visitors: { admitted, denied: entries.length - admitted, invited },
      bookings: courts.map(({ id, name, courtOpeningHours }) => {
        const all = games.filter(({ courtId }) => courtId === id);
        const played = all.filter(({ status }) => status === 'CONFIRMED');
        return {
          court: name,
          bookings: played.length,
          hours: played.reduce((sum, row) => sum + (+row.endsAt - +row.startsAt) / 3_600_000, 0),
          open: courtOpeningHours.reduce(
            (sum, { weekday, opensHour, closesHour }) =>
              sum + (closesHour - opensHour) * (weekdays[weekday] ?? 0),
            0,
          ),
          cancelled: all.length - played.length,
        };
      }),
      sports: sports.map(({ id, name }) => {
        const own = asked.filter(({ team }) => team.sportId === id);
        const squad = players.filter(({ team }) => team.sportId === id);
        const within = (at: Date | null) => !!at && at >= utcDay(from) && at <= utcDay(to);
        return {
          sport: name,
          requests: own.length,
          approved: own.filter(({ status }) => status === 'APPROVED').length,
          waiting: own.filter(({ status }) => status === 'PENDING').length,
          joined: squad.filter(({ joinedOn }) => within(joinedOn)).length,
          left: squad.filter(({ leftOn }) => within(leftOn)).length,
          players: squad.filter(({ leftOn }) => !leftOn || leftOn > utcDay(to)).length,
        };
      }),
      trips: [...trips.values()]
        .sort((a, b) => +a.startsAt - +b.startsAt)
        .map(({ id, title, startsAt, capacity }) => {
          const own = seats.filter(({ trip }) => trip.id === id);
          const sure = own.filter(({ status }) => status === 'CONFIRMED');
          return {
            trip: title,
            startsOn: todayIn(club.timezone, startsAt),
            bookings: sure.length,
            people: sure.reduce((sum, { people }) => sum + people, 0),
            cancelled: own.length - sure.length,
            taken: taken.find(({ seatOnTripId }) => seatOnTripId === id)?._count ?? 0,
            capacity,
          };
        }),
      equipment: {
        requests: equipment.length,
        confirmed: equipment.filter(({ status }) => status === 'CONFIRMED').length,
        ordered: equipment.filter(({ status }) => status === 'ORDERED').length,
      },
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
