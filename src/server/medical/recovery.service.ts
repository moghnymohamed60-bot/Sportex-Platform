import { type Recovery, todayIn } from '@/shared';
import type { Actor } from '../auth/actor';
import { clearancesAt } from '../coach/coach-context';
import { timeText } from '../coach/text';
import { AppError } from '../errors';
import { Clock } from '../clock';
import { MemberContext } from '../member/member-context';
import { isTaken } from '../db/is-taken';
import { Database } from '../db/database';
import { MedicalNotices } from './medical-notices';
import { logRead, medicalDetails, planView, questionView, sentPlan } from './medical-views';
import { createLogger } from '../logger';

const HOUR = 60 * 60_000;

/** My Recovery: read by the player, and by a parent while the player is under 18. */
export class RecoveryService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = createLogger(RecoveryService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly notices: MedicalNotices,
    private readonly clock: Clock,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.remind().catch((error: unknown) =>
        this.logger.error('Check-up reminders failed', (error as Error).stack),
      );
    }, HOUR / 4);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async get(actor: Actor, wanted?: string): Promise<Recovery> {
    const { db, people, now, today } = await this.readable(actor);
    if (wanted && !people.some(({ id }) => id === wanted)) throw notFound();
    const open = await db.medicalCase.findMany({
      where: { memberId: { in: people.map(({ id }) => id) }, status: 'OPEN' },
      include: medicalDetails.case,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    // Without a choice, whoever is recovering comes first.
    const memberId =
      wanted ??
      people.find(({ id }) => open.some((row) => row.memberId === id))?.id ??
      (people[0] as (typeof people)[number]).id;
    const [clearances, closed, reports] = await Promise.all([
      clearancesAt(db, [memberId], now),
      db.medicalCase.findMany({
        where: { memberId, status: 'CLOSED', diagnosis: { not: null } },
        include: { doctor: true },
        orderBy: [{ closedAt: 'desc' }, { id: 'desc' }],
      }),
      db.injuryReport.count({ where: { player: { memberId }, status: 'SENT' } }),
    ]);
    const mine = open.filter((row) => row.memberId === memberId);
    const current = mine.find((row) => sentPlan(row)) ?? null;
    const plan = current && sentPlan(current);
    const doctor =
      plan?.doctor ??
      (await db.staff.findFirst({
        where: { role: 'DOCTOR', deletedAt: null },
        orderBy: { id: 'asc' },
      }));
    const logs = plan
      ? await db.recoveryTaskLog.findMany({ where: { planId: plan.id, day: new Date(today) } })
      : [];
    await logRead(db, actor, 'recovery_plan', plan?.id, { memberId });
    const view = plan && planView(plan);
    return {
      now: now.toISOString(),
      today,
      people: people.map(({ id, fullName }, index) => ({
        memberId: id,
        fullName,
        you: index === 0,
      })),
      memberId,
      clearance: {
        status: clearances.onHold(memberId) ? 'MEDICAL_HOLD' : 'CLEARED',
        at: clearances.of(memberId)?.effectiveAt.toISOString() ?? null,
      },
      waiting: !plan && (mine.length > 0 || reports > 0),
      doctor: doctor && { fullName: doctor.fullName, title: doctor.title },
      plan: current &&
        plan &&
        view && {
          ...view,
          id: plan.id,
          sentAt: (plan.sentAt as Date).toISOString(),
          diagnosis: current.diagnosis,
          severity: current.severity,
          checkedAt: current.createdAt.toISOString(),
          happened: current.injuryReport && {
            at: current.injuryReport.happenedAt.toISOString(),
            during: current.injuryReport.session?.title ?? null,
          },
          acknowledgedAt:
            plan.recoveryAcknowledgements
              .find(({ userId }) => userId === actor.userId)
              ?.acknowledgedAt.toISOString() ?? null,
          done: view.sections.treatment.map(
            (_task, index) => logs.find(({ taskIndex }) => taskIndex === index)?.done ?? 0,
          ),
          questions: current.questions.map(questionView),
        },
      past: closed.map((row) => ({
        id: row.id,
        diagnosis: row.diagnosis as string,
        doctor: row.doctor.fullName,
        openedAt: row.createdAt.toISOString(),
        closedAt: (row.closedAt ?? row.updatedAt).toISOString(),
      })),
    };
  }

  /** "I've read and understood". The first time counts. */
  async acknowledge(actor: Actor, planId: string): Promise<void> {
    const { db, plan, me, now } = await this.plan(actor, planId);
    const once = { planId_userId: { planId, userId: actor.userId } };
    if (await db.recoveryAcknowledgement.findUnique({ where: once })) return;
    try {
      await db.recoveryAcknowledgement.create({
        data: { clubId: actor.clubId, planId, userId: actor.userId, acknowledgedAt: now },
      });
    } catch (error) {
      // Two taps at the same moment: the other one also tells the doctor.
      if (isTaken(error)) return;
      throw error;
    }
    await db.auditLog.create({
      data: {
        clubId: actor.clubId,
        actorId: actor.userId,
        action: 'RECOVERY_PLAN_READ',
        entity: 'recovery_plan',
        entityId: planId,
      },
    });
    await this.notices.tellDoctors(
      actor.clubId,
      `${me} read the recovery plan`,
      me === plan.medicalCase.member.fullName
        ? 'They confirmed that they understood it'
        : `For ${plan.medicalCase.member.fullName}`,
      plan.medicalCaseId,
    );
  }

  async setTask(actor: Actor, planId: string, taskIndex: number, done: number): Promise<void> {
    const { db, plan, today } = await this.plan(actor, planId);
    const task = planView(plan).sections.treatment[taskIndex];
    if (!task) throw new AppError('NOT_FOUND', 'This task does not exist.');
    if (task.unlocksOn && task.unlocksOn > today) {
      throw new AppError('CONFLICT', 'This task is not open yet.');
    }
    if (done > (task.timesPerDay ?? 1)) {
      throw new AppError('VALIDATION_FAILED', 'This is more than the plan asks for.', {
        done: 'too many',
      });
    }
    const day = new Date(today);
    const save = () =>
      db.recoveryTaskLog.upsert({
        where: { planId_day_taskIndex: { planId, day, taskIndex } },
        create: { clubId: actor.clubId, planId, day, taskIndex, done },
        update: { done },
      });
    await save().catch((error: unknown) => {
      // Two taps at the same moment: the row exists by now, so this one updates it.
      if (isTaken(error)) return save();
      throw error;
    });
  }

  async ask(actor: Actor, planId: string, question: string): Promise<void> {
    const { db, plan, me, now } = await this.plan(actor, planId);
    await db.recoveryQuestion.create({
      data: {
        clubId: actor.clubId,
        medicalCaseId: plan.medicalCaseId,
        askedById: actor.userId,
        question,
        createdAt: now,
      },
    });
    await this.notices.tellDoctors(
      actor.clubId,
      `${me} has a question`,
      `About the recovery of ${plan.medicalCase.member.fullName}`,
      plan.medicalCaseId,
    );
  }

  /** The day before a check-up. Each plan is reminded of once. */
  async remind(): Promise<void> {
    const now = this.clock.now();
    const rows = await this.prisma.unscoped.recoveryPlan.findMany({
      where: { sentAt: { not: null }, remindedAt: null, medicalCase: { status: 'OPEN' } },
      include: {
        club: true,
        medicalCase: { include: { recoveryPlans: { where: { sentAt: { not: null } } } } },
      },
    });
    for (const row of rows) {
      const { checkUp } = planView(row).sections;
      const until = checkUp ? Date.parse(checkUp.at) - now.getTime() : 0;
      if (!checkUp || until <= 0 || until > 24 * HOUR) continue;
      const newer = row.medicalCase.recoveryPlans.some(
        ({ sentAt }) => (sentAt as Date) > (row.sentAt as Date),
      );
      if (newer) continue;
      const { count } = await this.prisma.unscoped.recoveryPlan.updateMany({
        where: { id: row.id, remindedAt: null },
        data: { remindedAt: now },
      });
      if (!count) continue;
      const { timezone } = row.club;
      const at = new Date(checkUp.at);
      const when = todayIn(timezone, at) === todayIn(timezone, now) ? 'Today' : 'Tomorrow';
      await this.notices.tellPlayer(row.clubId, row.medicalCase.memberId, {
        type: 'RECOVERY_PLAN',
        title: 'Your check-up is coming up',
        parentTitle: (name) => `${name} has a check-up`,
        body: `${when} at ${timeText(at, timezone)}, ${checkUp.place}`,
      });
    }
  }

  private async readable(actor: Actor) {
    const { db, club, member } = await this.context.load(actor);
    const now = this.clock.now();
    const today = todayIn(club.timezone, now);
    const people = await this.context.wards(actor, today);
    return { db, now, today, me: member.fullName, people };
  }

  private async plan(actor: Actor, id: string) {
    const loaded = await this.readable(actor);
    const plan = await loaded.db.recoveryPlan.findFirst({
      where: {
        id,
        sentAt: { not: null },
        medicalCase: { status: 'OPEN', memberId: { in: loaded.people.map((one) => one.id) } },
      },
      include: { medicalCase: { include: { member: true } } },
    });
    if (!plan) throw notFound();
    return { ...loaded, plan };
  }
}

const notFound = () => new AppError('NOT_FOUND', 'This recovery plan does not exist.');
