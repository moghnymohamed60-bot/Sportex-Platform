import {
  addDays,
  injurySummarySchema,
  shortTeamName,
  todayIn,
  zonedToUtc,
  type InjuryReportPage,
  type InjurySummary,
  type InjurySummaryQuery,
  type SendInjurySummaryInput,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { clearancesAt } from '../coach/coach-context';
import { Database } from '../db/database';
import { AppError } from '../errors';
import { isoDay } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';

const utcDay = (day: string) => new Date(`${day}T00:00:00Z`);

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
      sent: sent.map((row) => ({
        id: row.id,
        startsOn: isoDay(row.startsOn),
        endsOn: isoDay(row.endsOn),
        sentAt: (row.sentAt as Date).toISOString(),
        by: row.createdBy.staff?.fullName ?? '',
        scope: injurySummarySchema.parse(row.figures).scope,
      })),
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
