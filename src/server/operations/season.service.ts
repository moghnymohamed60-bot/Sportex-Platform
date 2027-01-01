import {
  addDays,
  shortTeamName,
  todayIn,
  zonedToUtc,
  WEEKLY_MOST,
  type AddWeeklyInput,
  type ChangeWeeklyInput,
  type CoachSeason,
  type RemindCoachInput,
  type SaveSeasonInput,
  type SaveSeasonPlanInput,
  type Season,
  type SeasonClash,
  type SeasonPage,
  type SeasonQuery,
  type WeeklySession,
} from '@/shared';
import type { Prisma } from '../../generated/mysql/client';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { CoachContext } from '../coach/coach-context';
import { dayText } from '../coach/text';
import { Database } from '../db/database';
import type { ClubClient } from '../db/for-club';
import { isTaken } from '../db/is-taken';
import { lockClub } from '../db/numbering';
import { AppError } from '../errors';
import { isoDay } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';
import { clashesOf, minutesOf, occurrences, overlaps } from './season-rules';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const utcDay = (day: string) => new Date(`${day}T00:00:00Z`);

const withBreaks = { breaks: { orderBy: { startsOn: 'asc' } } } as const;
type SeasonRow = Prisma.SeasonGetPayload<{ include: typeof withBreaks }>;

const planDetails = {
  team: { include: { sport: true, coach: true } },
  sessions: {
    include: { facility: true, coach: true },
    orderBy: [{ weekday: 'asc' }, { startsAt: 'asc' }],
  },
} as const satisfies Prisma.TrainingPlanInclude;
type PlanRow = Prisma.TrainingPlanGetPayload<{ include: typeof planDetails }>;

const teamName = (team: { name: string; sport: { name: string } }) =>
  `${team.sport.name} ${shortTeamName(team.name)}`;

/**
 * A season of training. The coach or the club's office writes the week of a team, the office
 * publishes it, and only then the sessions exist for the players.
 */
export class SeasonService {
  constructor(
    private readonly prisma: Database,
    private readonly coaches: CoachContext,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  async page(actor: Actor, query: SeasonQuery): Promise<SeasonPage> {
    const { db, club, now, today } = await this.load(actor);
    const [seasons, sports, places] = await Promise.all([
      db.season.findMany({ include: withBreaks, orderBy: { startsOn: 'asc' } }),
      db.sport.findMany({
        where: { isActive: true, teams: { some: { deletedAt: null } } },
        include: {
          teams: {
            where: { deletedAt: null },
            include: { sport: true, coach: true },
            orderBy: [{ bornFrom: 'desc' }, { id: 'asc' }],
          },
        },
        orderBy: { name: 'asc' },
      }),
      placesOf(db),
    ]);
    const season = pick(seasons, query.season, today);
    const plans = season ? await plansOf(db, season.id) : [];
    const sport =
      sports.find(({ id }) => id === query.sport) ??
      sports.find(({ teams }) => teams.some(({ id }) => id === query.team)) ??
      sports.find(({ id }) => plans.some(({ team }) => team.sportId === id)) ??
      sports[0];
    const planOf = (teamId: string) => plans.find((plan) => plan.teamId === teamId);
    const teams = sport?.teams ?? [];
    const team =
      teams.find(({ id }) => id === query.team) ??
      teams.find(({ id }) => planOf(id)) ??
      teams.find(({ coach }) => coach) ??
      teams[0];
    const clashes = clashViews(plans);
    const mine = clashes.filter(({ rows }) =>
      rows.some((row) => teams.some(({ id }) => id === row.team.id)),
    );
    const plan = team && planOf(team.id);

    const during = season && {
      gte: zonedToUtc(isoDay(season.startsOn), '00:00', club.timezone),
      lt: zonedToUtc(addDays(isoDay(season.endsOn), 1), '00:00', club.timezone),
    };
    const sessions = during
      ? await db.session.findMany({
          where: {
            startsAt: during,
            type: { not: 'REST' },
            teamId: { in: teams.map(({ id }) => id) },
            OR: [{ deletedAt: null }, { cancelledAt: { not: null } }],
          },
          orderBy: { startsAt: 'asc' },
        })
      : [];

    // What is published counts as it is. The rest counts as it is planned.
    const planned = season
      ? plans
          .filter((row) => row.team.sportId === sport?.id && row.status !== 'PUBLISHED')
          .flatMap((row) =>
            row.sessions.flatMap((weekly) =>
              occurrences(seasonView(season), weekly.weekday).map((day) => ({
                day,
                weekly,
                teamId: row.teamId,
              })),
            ),
          )
      : [];
    const real = sessions.filter(({ deletedAt }) => !deletedAt);
    const training = real.filter(({ type }) => type !== 'MATCH');
    const minutes =
      planned.reduce((sum, { weekly }) => sum + minutesOf(weekly), 0) +
      training.reduce((sum, { startsAt, endsAt }) => sum + (+endsAt - +startsAt) / 60_000, 0);

    const calendar: SeasonPage['calendar'] = [
      ...planned
        .filter(({ teamId }) => teamId === team?.id)
        .map(({ day, weekly }) => ({
          day,
          state: 'TRAINING' as const,
          sessionId: null,
          title: weekly.title,
          from: weekly.startsAt,
        })),
      ...sessions
        .filter(({ teamId }) => teamId === team?.id)
        .map((row) => ({
          day: todayIn(club.timezone, row.startsAt),
          state: row.deletedAt
            ? ('CANCELLED' as const)
            : row.type === 'MATCH'
              ? ('MATCH' as const)
              : ('TRAINING' as const),
          sessionId: row.id,
          title: row.title,
          from: clockIn(row.startsAt, club.timezone),
        })),
      ...(season?.breaks ?? []).flatMap((pause) => {
        const days: SeasonPage['calendar'] = [];
        for (let day = isoDay(pause.startsOn); day <= isoDay(pause.endsOn); day = addDays(day, 1)) {
          days.push({ day, state: 'BREAK', sessionId: null, title: pause.name, from: null });
        }
        return days;
      }),
    ];
    return {
      now: now.toISOString(),
      today,
      seasons: seasons.map(seasonView),
      season: season ? seasonView(season) : null,
      sports: sports.map(({ id, name }) => ({ id, name })),
      sport: sport ? { id: sport.id, name: sport.name } : null,
      teams: teams.map((row) => {
        const own = planOf(row.id);
        return {
          id: row.id,
          name: shortTeamName(row.name),
          coach: row.coach?.fullName ?? null,
          status: own?.status ?? 'NONE',
          sessionsAWeek: own?.sessions.length ?? 0,
        };
      }),
      team: team
        ? {
            id: team.id,
            name: teamName(team),
            coach: team.coach?.fullName ?? null,
            planId: plan?.id ?? null,
            status: plan?.status ?? 'NONE',
            week: plan ? weekView(plan, clashes) : [],
          }
        : null,
      numbers: {
        trainings: planned.length + training.length,
        matches: real.length - training.length,
        hours: Math.round(minutes / 60),
      },
      clashes: mine,
      calendar: calendar.sort((a, b) =>
        `${a.day}${a.from ?? ''}`.localeCompare(`${b.day}${b.from ?? ''}`),
      ),
      places,
      others: plans
        .filter(({ teamId }) => teamId !== team?.id)
        .flatMap((row) =>
          row.sessions.map((weekly) => ({
            id: weekly.id,
            weekday: weekly.weekday,
            from: weekly.startsAt,
            to: weekly.endsAt,
            team: teamName(row.team),
            coach: (weekly.coach ?? row.team.coach)?.fullName ?? null,
            place: weekly.facility && { id: weekly.facility.id, name: weekly.facility.name },
          })),
        ),
    };
  }

  async save(actor: Actor, id: string | null, input: SaveSeasonInput): Promise<{ id: string }> {
    const { clubId } = actor;
    const { breaks, ...rest } = input;
    const data = { name: rest.name, startsOn: utcDay(rest.startsOn), endsOn: utcDay(rest.endsOn) };
    const pauses = breaks.map((pause) => ({
      clubId,
      name: pause.name,
      startsOn: utcDay(pause.startsOn),
      endsOn: utcDay(pause.endsOn),
    }));
    try {
      return await this.prisma.unscoped.$transaction(async (tx) => {
        await lockClub(tx, clubId);
        if (!id) {
          const season = await tx.season.create({
            data: { ...data, clubId, breaks: { create: pauses } },
          });
          await audit(tx, actor, 'SEASON_SAVED', 'season', season.id);
          return { id: season.id };
        }
        const old = await tx.season.findFirst({ where: { id, clubId }, include: withBreaks });
        if (!old) throw noSeason();
        const before = seasonView(old);
        const moved =
          JSON.stringify([before.startsOn, before.endsOn, before.breaks]) !==
          JSON.stringify([
            input.startsOn,
            input.endsOn,
            [...breaks]
              .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
              .map(({ name, startsOn, endsOn }) => ({ name, startsOn, endsOn })),
          ]);
        if (
          moved &&
          (await tx.trainingPlan.findFirst({
            where: { seasonId: id, clubId, status: 'PUBLISHED' },
          }))
        ) {
          throw new AppError(
            'CONFLICT',
            'Players already have sessions of this season. Cancel single days instead.',
          );
        }
        await tx.season.update({ where: { id }, data });
        await tx.seasonBreak.deleteMany({ where: { seasonId: id, clubId } });
        await tx.seasonBreak.createMany({
          data: pauses.map((pause) => ({ ...pause, seasonId: id })),
        });
        await audit(tx, actor, 'SEASON_SAVED', 'season', id);
        return { id };
      });
    } catch (error) {
      if (isTaken(error)) {
        throw new AppError('CONFLICT', 'This season is already in the list.', { name: 'taken' });
      }
      throw error;
    }
  }

  /**
   * Puts one training time on days of a team's week. What the office plans itself needs nobody's
   * approval, so the plan can be published at once.
   */
  async addWeekly(actor: Actor, input: AddWeeklyInput): Promise<{ added: number }> {
    const { teamId, seasonId, weekdays, from, to, ...rest } = input;
    const days = [...new Set(weekdays)];
    return this.changeWeek(actor, { teamId, seasonId }, async (tx, { planId, free }) => {
      const rows = days.map((weekday) => ({ ...rest, weekday, startsAt: from, endsAt: to }));
      const { coachId, count } = await free(rows);
      if (count + rows.length > WEEKLY_MOST) {
        throw new AppError('CONFLICT', `A team has ${WEEKLY_MOST} training times a week at most.`);
      }
      const plan = await planId();
      await tx.trainingPlanSession.createMany({
        data: rows.map((row) => ({ ...row, clubId: actor.clubId, planId: plan, coachId })),
      });
      return { added: rows.length };
    });
  }

  /** Gives one weekly training another day, time, place or name before the plan is published. */
  async changeWeekly(actor: Actor, id: string, input: ChangeWeeklyInput): Promise<void> {
    const { from, to, ...rest } = input;
    const row = { ...rest, startsAt: from, endsAt: to };
    await this.changeWeek(actor, await this.weekOf(actor, id), async (tx, { planId, free }) => {
      await free([row], id);
      await planId();
      const { count } = await tx.trainingPlanSession.updateMany({
        where: { id, clubId: actor.clubId },
        data: row,
      });
      // The coach saved the week again in the meantime.
      if (!count) throw noWeekly();
    });
  }

  async removeWeekly(actor: Actor, id: string): Promise<void> {
    const { clubId } = actor;
    const key = await this.weekOf(actor, id);
    await this.changeWeek(actor, key, async (tx, { planId }) => {
      const plan = await planId();
      await tx.trainingPlanSession.deleteMany({ where: { id, clubId } });
      // A week without training is no plan.
      if (!(await tx.trainingPlanSession.count({ where: { planId: plan, clubId } }))) {
        await tx.trainingPlan.deleteMany({ where: { id: plan, clubId } });
      }
    });
  }

  private async weekOf(actor: Actor, id: string) {
    const weekly = await this.prisma.forClub(actor.clubId).trainingPlanSession.findFirst({
      where: { id },
      include: { plan: true },
    });
    if (!weekly) throw noWeekly();
    return { teamId: weekly.plan.teamId, seasonId: weekly.plan.seasonId };
  }

  /** One change by the office to a week that is not published yet, with what it must not break. */
  private async changeWeek<T>(
    actor: Actor,
    { teamId, seasonId }: { teamId: string; seasonId: string },
    change: (
      tx: Prisma.TransactionClient,
      week: {
        /** The plan that the change belongs to. It is made when there is none. */
        planId: () => Promise<string>;
        /** Refuses a time when the team, its coach or the place is needed somewhere else. */
        free: (
          wanted: { weekday: number; startsAt: string; endsAt: string; facilityId: string }[],
          except?: string,
        ) => Promise<{ coachId: string | null; count: number }>;
      },
    ) => Promise<T>,
  ): Promise<T> {
    const { db, today } = await this.load(actor);
    const { clubId } = actor;
    const [season, team, places] = await Promise.all([
      db.season.findFirst({ where: { id: seasonId } }),
      db.team.findFirst({ where: { id: teamId, deletedAt: null }, include: { coach: true } }),
      placesOf(db),
    ]);
    if (!season) throw noSeason();
    if (!team) throw new AppError('NOT_FOUND', 'This team does not exist.');
    if (isoDay(season.endsOn) < today) throw new AppError('CONFLICT', 'This season is over.');
    return this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const key = { teamId_seasonId: { teamId, seasonId } };
      const old = await tx.trainingPlan.findUnique({ where: key });
      if (old?.status === 'PUBLISHED') {
        throw new AppError('CONFLICT', 'This plan is published. Change single sessions instead.');
      }
      return change(tx, {
        planId: async () => {
          const plan = await tx.trainingPlan.upsert({
            where: key,
            create: { clubId, teamId, seasonId, status: 'READY' },
            update: { status: 'READY' },
          });
          await audit(tx, actor, 'SEASON_PLAN_SAVED', 'training_plan', plan.id);
          return plan.id;
        },
        free: async (wanted, except) => {
          const plans = await tx.trainingPlan.findMany({
            where: { clubId, seasonId, team: { deletedAt: null } },
            include: planDetails,
          });
          for (const row of wanted) {
            const place = places.find(({ id }) => id === row.facilityId);
            if (!place) {
              throw new AppError('VALIDATION_FAILED', 'Choose a place from the list.', {
                facilityId: 'Choose a place from the list.',
              });
            }
            for (const plan of plans) {
              for (const other of plan.sessions) {
                if (other.id === except || other.weekday !== row.weekday) continue;
                if (!overlaps(other, row)) continue;
                const own = plan.teamId === teamId;
                const coach = other.coach ?? plan.team.coach;
                const who = own
                  ? teamName(plan.team)
                  : other.facilityId === row.facilityId
                    ? place.name
                    : coach && coach.id === team.coachId
                      ? coach.fullName
                      : null;
                if (!who) continue;
                throw new AppError(
                  'CONFLICT',
                  own
                    ? `${who} already trains on ${DAYS[row.weekday]} from ${other.startsAt} to ${other.endsAt}.`
                    : `${who} is with ${teamName(plan.team)} on ${DAYS[row.weekday]} from ${other.startsAt} to ${other.endsAt}.`,
                );
              }
            }
          }
          return {
            coachId: team.coachId,
            count: plans.find((plan) => plan.teamId === teamId)?.sessions.length ?? 0,
          };
        },
      });
    });
  }

  /** Gives one weekly session another place, in every week that is still to come. */
  async moveWeekly(actor: Actor, id: string, facilityId: string): Promise<{ changed: number }> {
    const { db, club, now } = await this.load(actor);
    const { clubId } = actor;
    const [weekly, facility] = await Promise.all([
      db.trainingPlanSession.findFirst({
        where: { id },
        include: { plan: { include: { team: { include: { sport: true, coach: true } } } } },
      }),
      db.facility.findFirst({
        where: { id: facilityId, isActive: true, kind: { not: 'CLUBHOUSE' } },
      }),
    ]);
    if (!weekly) throw noWeekly();
    if (!facility) {
      throw new AppError('VALIDATION_FAILED', 'Choose a place from the list.', {
        facilityId: 'Choose a place from the list.',
      });
    }
    if (weekly.facilityId === facilityId) return { changed: 0 };
    const { plan } = weekly;
    const changed = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const others = await tx.trainingPlanSession.findMany({
        where: {
          clubId,
          facilityId,
          weekday: weekly.weekday,
          id: { not: id },
          plan: { seasonId: plan.seasonId },
        },
        include: { plan: { include: { team: { include: { sport: true } } } } },
      });
      const other = others.find(
        (row) => row.startsAt < weekly.endsAt && weekly.startsAt < row.endsAt,
      );
      if (other) {
        const message = `${facility.name} belongs to ${teamName(other.plan.team)} on ${DAYS[weekly.weekday]} from ${other.startsAt} to ${other.endsAt}.`;
        throw new AppError('CONFLICT', message, { facilityId: message });
      }
      const sessions = await tx.session.findMany({
        where: { clubId, planSessionId: id, deletedAt: null, startsAt: { gt: now } },
      });
      const busy = await this.busy(tx, clubId, [facilityId], sessions);
      const clash = busy(sessions.map((session) => ({ ...session, facilityId })));
      if (clash) {
        const message = `${facility.name} is not free on ${dayText(clash.startsAt, club.timezone)}.`;
        throw new AppError('CONFLICT', message, { facilityId: message });
      }
      await tx.trainingPlanSession.update({ where: { id }, data: { facilityId } });
      await tx.session.updateMany({
        where: { id: { in: sessions.map((session) => session.id) } },
        data: { facilityId, location: facility.name },
      });
      await audit(tx, actor, 'SEASON_COURT_CHANGED', 'training_plan', plan.id);
      return sessions.length;
    });
    const notice = {
      type: 'TRAINING' as const,
      title: `${teamName(plan.team)}: ${facility.name}`,
      body: `${weekly.title}, every ${DAYS[weekly.weekday]} at ${weekly.startsAt}`,
    };
    if (plan.team.coach) {
      await this.notifier.send({
        ...notice,
        clubId,
        userId: plan.team.coach.userId,
        deepLink: `/coach/season?team=${plan.teamId}`,
      });
    }
    if (changed) await this.tellPlayers(actor, plan.teamId, notice);
    return { changed };
  }

  /** Makes the sessions of the whole season out of a weekly plan. */
  async publish(actor: Actor, planId: string): Promise<{ sessions: number }> {
    const { club, today } = await this.load(actor);
    const { clubId } = actor;
    const zone = club.timezone;
    const { plan, count } = await this.prisma.unscoped.$transaction(
      async (tx) => {
        await lockClub(tx, clubId);
        const found = await tx.trainingPlan.findFirst({
          where: { id: planId, clubId },
          include: { ...planDetails, season: { include: withBreaks } },
        });
        if (!found) throw new AppError('NOT_FOUND', 'This plan does not exist.');
        if (found.status !== 'READY') {
          throw new AppError(
            'CONFLICT',
            found.status === 'PUBLISHED'
              ? 'This plan is already published.'
              : 'The coach is still working on this plan.',
          );
        }
        const rivals = await tx.trainingPlan.findMany({
          where: { clubId, seasonId: found.seasonId },
          include: planDetails,
        });
        const clash = clashViews(rivals).find(({ rows }) =>
          rows.some(({ team }) => team.id === found.teamId),
        );
        if (clash) {
          throw new AppError(
            'CONFLICT',
            `${clash.name} is needed twice on ${DAYS[clash.weekday]} from ${clash.from} to ${clash.to}. Change a court or a time first.`,
          );
        }
        // Today's training would come as a surprise, so the plan counts from tomorrow.
        const rows = found.sessions.flatMap((weekly) =>
          occurrences(seasonView(found.season), weekly.weekday, addDays(today, 1)).map((day) => ({
            clubId,
            teamId: found.teamId,
            type: weekly.type,
            title: weekly.title,
            startsAt: zonedToUtc(day, weekly.startsAt, zone),
            endsAt: zonedToUtc(day, weekly.endsAt, zone),
            location: weekly.facility?.name ?? null,
            facilityId: weekly.facilityId,
            planSessionId: weekly.id,
            drills: [],
          })),
        );
        if (!rows.length) throw new AppError('CONFLICT', 'This season has no days left.');
        const busy = await this.busy(
          tx,
          clubId,
          found.sessions.flatMap(({ facilityId }) => facilityId ?? []),
          rows,
          found.teamId,
        );
        const taken = busy(rows);
        if (taken) {
          throw new AppError(
            'CONFLICT',
            `${taken.location ?? 'The team'} is not free on ${dayText(taken.startsAt, zone)}. Change that session first.`,
          );
        }
        await tx.session.createMany({ data: rows });
        await tx.trainingPlan.update({
          where: { id: planId },
          data: { status: 'PUBLISHED', publishedAt: this.clock.now() },
        });
        await audit(tx, actor, 'SEASON_PLAN_PUBLISHED', 'training_plan', planId);
        return { plan: found, count: rows.length };
      },
      { timeout: 20_000 },
    );
    const notice = {
      type: 'TRAINING' as const,
      title: `${plan.season.name}: ${teamName(plan.team)}`,
      body: `The training plan is out. ${plan.sessions.length} sessions a week from ${dayText(
        zonedToUtc(isoDay(plan.season.startsOn), '12:00', zone),
        zone,
      )}.`,
    };
    await this.tellPlayers(actor, plan.teamId, notice);
    if (plan.team.coach) {
      await this.notifier.send({
        ...notice,
        clubId,
        userId: plan.team.coach.userId,
        deepLink: `/coach/season?team=${plan.teamId}`,
      });
    }
    return { sessions: count };
  }

  async remind(actor: Actor, { teamId, seasonId }: RemindCoachInput): Promise<void> {
    const db = this.prisma.forClub(actor.clubId);
    const [team, season] = await Promise.all([
      db.team.findFirst({
        where: { id: teamId, deletedAt: null },
        include: { sport: true, coach: true },
      }),
      db.season.findFirst({ where: { id: seasonId } }),
    ]);
    if (!team || !season) throw noSeason();
    if (!team.coach) throw new AppError('CONFLICT', 'This team has no coach yet.');
    await this.notifier.send({
      clubId: actor.clubId,
      userId: team.coach.userId,
      type: 'TRAINING',
      title: `${season.name}: the plan of ${teamName(team)} is missing`,
      body: 'The club is waiting for your weekly training plan.',
      deepLink: `/coach/season?team=${teamId}`,
    });
  }

  // ---- The coach

  async forCoach(actor: Actor, teamId?: string): Promise<CoachSeason> {
    const { db, team, base, today } = await this.coaches.forTeam(actor, teamId);
    const [seasons, places] = await Promise.all([
      db.season.findMany({ include: withBreaks, orderBy: { startsOn: 'asc' } }),
      placesOf(db),
    ]);
    const season = pick(seasons, undefined, today);
    const plans = season ? await plansOf(db, season.id) : [];
    const plan = plans.find((row) => row.teamId === team?.id);
    const clashes = clashViews(plans);
    return {
      ...base,
      season: season ? seasonView(season) : null,
      status: plan?.status ?? 'NONE',
      week: plan ? weekView(plan, clashes) : [],
      clashes: clashes.filter(({ rows }) => rows.some((row) => row.team.id === team?.id)),
      places,
    };
  }

  async savePlan(actor: Actor, input: SaveSeasonPlanInput): Promise<{ clashes: number }> {
    const { db, coach, team, today } = await this.coaches.forTeam(actor, input.teamId);
    const { clubId } = actor;
    const [season, places] = await Promise.all([
      db.season.findFirst({ where: { id: input.seasonId } }),
      placesOf(db),
    ]);
    if (!season || !team) throw noSeason();
    if (isoDay(season.endsOn) < today) throw new AppError('CONFLICT', 'This season is over.');
    input.sessions.forEach((row, index) => {
      if (!places.some(({ id }) => id === row.facilityId)) {
        throw new AppError('VALIDATION_FAILED', 'Choose a place from the list.', {
          [`sessions.${index}.facilityId`]: 'Choose a place from the list.',
        });
      }
      const twice = input.sessions.findIndex(
        (other, at) =>
          at < index && other.weekday === row.weekday && other.from < row.to && row.from < other.to,
      );
      if (twice >= 0) {
        throw new AppError('VALIDATION_FAILED', 'Two sessions are at the same time.', {
          [`sessions.${index}.from`]: 'Another session is at this time.',
        });
      }
    });
    const status = input.ready ? ('READY' as const) : ('DRAFT' as const);
    await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const key = { teamId_seasonId: { teamId: input.teamId, seasonId: input.seasonId } };
      const old = await tx.trainingPlan.findUnique({ where: key });
      if (old?.status === 'PUBLISHED') {
        throw new AppError(
          'CONFLICT',
          'This plan is published. Change single sessions in the training plan.',
        );
      }
      const plan = await tx.trainingPlan.upsert({
        where: key,
        create: { clubId, teamId: input.teamId, seasonId: input.seasonId, status },
        update: { status },
      });
      await tx.trainingPlanSession.deleteMany({ where: { planId: plan.id, clubId } });
      await tx.trainingPlanSession.createMany({
        data: input.sessions.map(({ from, to, ...row }) => ({
          ...row,
          clubId,
          planId: plan.id,
          coachId: coach.id,
          startsAt: from,
          endsAt: to,
        })),
      });
      await audit(tx, actor, 'SEASON_PLAN_SAVED', 'training_plan', plan.id);
    });
    if (input.ready) {
      await this.notifier.sendToAdmins({
        clubId,
        type: 'TRAINING',
        title: `${season.name}: plan of ${team.name} is ready`,
        body: `${coach.fullName}, ${input.sessions.length} sessions a week`,
        deepLink: `/admin/sessions/season?season=${season.id}&team=${team.id}`,
      });
    }
    const clashes = clashViews(await plansOf(db, season.id));
    return {
      clashes: clashes.filter(({ rows }) => rows.some((row) => row.team.id === team.id)).length,
    };
  }

  /** Reads everything that is in the way once, so that a season needs few queries. */
  private async busy(
    tx: Prisma.TransactionClient,
    clubId: string,
    facilityIds: string[],
    rows: { startsAt: Date; endsAt: Date }[],
    teamId?: string,
  ) {
    if (!rows.length) return () => undefined;
    const during = {
      clubId,
      startsAt: { lt: new Date(Math.max(...rows.map(({ endsAt }) => +endsAt))) },
      endsAt: { gt: new Date(Math.min(...rows.map(({ startsAt }) => +startsAt))) },
    };
    const [sessions, repairs] = await Promise.all([
      tx.session.findMany({
        where: {
          ...during,
          deletedAt: null,
          type: { not: 'REST' },
          OR: [{ facilityId: { in: facilityIds } }, ...(teamId ? [{ teamId }] : [])],
        },
        select: { id: true, facilityId: true, teamId: true, startsAt: true, endsAt: true },
      }),
      tx.maintenanceWindow.findMany({
        where: { ...during, cancelledAt: null, facilityId: { in: facilityIds } },
        select: { id: true, facilityId: true, startsAt: true, endsAt: true },
      }),
    ]);
    const taken = [...sessions, ...repairs.map((row) => ({ ...row, teamId: null }))];
    return <T extends { id?: string; startsAt: Date; endsAt: Date; facilityId: string | null }>(
      wanted: T[],
    ) =>
      wanted.find((row) =>
        taken.some(
          (other) =>
            other.id !== row.id &&
            other.startsAt < row.endsAt &&
            row.startsAt < other.endsAt &&
            ((!!row.facilityId && other.facilityId === row.facilityId) ||
              (!!teamId && other.teamId === teamId)),
        ),
      );
  }

  private async tellPlayers(
    { clubId }: Actor,
    teamId: string,
    notice: { type: 'TRAINING'; title: string; body: string },
  ) {
    const players = await this.prisma.forClub(clubId).teamPlayer.findMany({
      where: { teamId, leftOn: null, member: { userId: { not: null } } },
      include: { member: { select: { userId: true } } },
    });
    for (const { member } of players) {
      await this.notifier.send({
        clubId,
        userId: member.userId as string,
        deepLink: '/schedule',
        ...notice,
      });
    }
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

const noSeason = () => new AppError('NOT_FOUND', 'This season does not exist.');

const noWeekly = () => new AppError('NOT_FOUND', 'This weekly session does not exist.');

const plansOf = (db: ClubClient, seasonId: string) =>
  db.trainingPlan.findMany({
    where: { seasonId, team: { deletedAt: null } },
    include: planDetails,
  });

async function placesOf(db: ClubClient) {
  const rows = await db.facility.findMany({
    where: { isActive: true, kind: { not: 'CLUBHOUSE' } },
    orderBy: { name: 'asc' },
  });
  return rows.map(({ id, name }) => ({ id, name }));
}

/** The season that was asked for, or the one that runs or comes next, or the last one. */
function pick(seasons: SeasonRow[], id: string | undefined, today: string) {
  if (id) {
    const found = seasons.find((season) => season.id === id);
    if (!found) throw noSeason();
    return found;
  }
  return seasons.find(({ endsOn }) => isoDay(endsOn) >= today) ?? seasons.at(-1) ?? null;
}

const seasonView = (row: SeasonRow): Season => ({
  id: row.id,
  name: row.name,
  startsOn: isoDay(row.startsOn),
  endsOn: isoDay(row.endsOn),
  breaks: row.breaks.map(({ name, startsOn, endsOn }) => ({
    name,
    startsOn: isoDay(startsOn),
    endsOn: isoDay(endsOn),
  })),
});

function clashViews(plans: PlanRow[]): SeasonClash[] {
  const rows = plans.flatMap(({ team, sessions }) =>
    sessions.map((session) => {
      // A week that was planned before the team had a coach.
      const coach = session.coach ?? team.coach;
      return {
        ...session,
        coach,
        coachId: coach?.id ?? null,
        teamId: team.id,
        teamName: teamName(team),
      };
    }),
  );
  return clashesOf(rows).map(({ kind, a, b }) => ({
    kind,
    weekday: a.weekday,
    from: a.startsAt > b.startsAt ? a.startsAt : b.startsAt,
    to: a.endsAt < b.endsAt ? a.endsAt : b.endsAt,
    name: (kind === 'PLACE' ? a.facility?.name : a.coach?.fullName) ?? '',
    rows: [a, b].map(({ id, teamId, teamName: name }) => ({ id, team: { id: teamId, name } })),
  }));
}

const weekView = (plan: PlanRow, clashes: SeasonClash[]): WeeklySession[] =>
  plan.sessions.map((row) => ({
    id: row.id,
    weekday: row.weekday,
    from: row.startsAt,
    to: row.endsAt,
    title: row.title,
    type: row.type as WeeklySession['type'],
    place: row.facility ? { id: row.facility.id, name: row.facility.name } : null,
    coach: (row.coach ?? plan.team.coach)?.fullName ?? null,
    clash: clashes.some(({ rows }) => rows.some(({ id }) => id === row.id)),
  }));

/** "17:30" on the club's wall. */
const clockIn = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(at);

function audit(
  tx: Prisma.TransactionClient,
  { clubId, userId }: Actor,
  action: string,
  entity: string,
  entityId: string,
) {
  return tx.auditLog.create({ data: { clubId, actorId: userId, action, entity, entityId } });
}
