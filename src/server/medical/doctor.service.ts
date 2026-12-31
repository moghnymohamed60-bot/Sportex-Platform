import {
  type CaseItem,
  type CasePage,
  type CaseQuery,
  type CaseStage,
  type ClearanceStatus,
  type DoctorDesk,
  type InjuryReport,
  type MedicalCase,
  type PlanDraft,
  type PlanSuggestion,
  type SaveDiagnosisInput,
  todayIn,
  zonedToUtc,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { clearancesAt } from '../coach/coach-context';
import { AppError } from '../errors';
import { Clock } from '../clock';
import { lockClub } from '../db/numbering';
import type { Prisma } from '../../generated/mysql/client';
import { Database } from '../db/database';
import { MedicalFilesService } from './medical-files.service';
import { MedicalNotices } from './medical-notices';
import {
  caseItem,
  casePlayer,
  type CaseRow,
  logRead,
  medicalDetails,
  planView,
  questionView,
  reportItem,
  reportView,
  sentPlan,
  stageOf,
} from './medical-views';
import { suggestPlan, suggestionPoints } from './suggestion';

type Tx = Prisma.TransactionClient;
const urgency: Record<CaseStage, number> = {
  NEW: 0,
  READY_TO_CLEAR: 1,
  TREATMENT: 2,
  RECOVERY: 3,
  CLOSED: 4,
};

/** The medical desk. Every doctor of the club shares its cases. */
export class DoctorService {
  constructor(
    private readonly prisma: Database,
    private readonly notices: MedicalNotices,
    private readonly files: MedicalFilesService,
    private readonly clock: Clock,
  ) {}

  async desk(actor: Actor): Promise<DoctorDesk> {
    const { db, club, doctor, now, today } = await this.load(actor);
    const [reports, cases, reportsThisMonth] = await Promise.all([
      db.injuryReport.findMany({ where: { status: 'SENT' }, include: medicalDetails.report }),
      db.medicalCase.findMany({ where: { status: 'OPEN' }, include: medicalDetails.case }),
      db.report.count({
        where: {
          kind: 'INJURY_SUMMARY',
          sentAt: { gte: zonedToUtc(`${today.slice(0, 7)}-01`, '00:00', club.timezone) },
        },
      }),
    ]);
    const memberIds = [
      ...reports.map((row) => row.player.memberId),
      ...cases.map((row) => row.memberId),
    ];
    const { onHold } = await clearancesAt(db, memberIds, now);
    await logRead(db, actor, 'medical_list', undefined, {
      reports: reports.map(({ id }) => id),
      cases: cases.map(({ id }) => id),
    });
    const queue: CaseItem[] = [
      ...reports.map((row) => reportItem(row, onHold)),
      ...cases.map((row) => caseItem(row, onHold, today, club.timezone)),
    ].sort(
      (a, b) =>
        Number(b.questions > 0) - Number(a.questions > 0) ||
        urgency[a.stage] - urgency[b.stage] ||
        a.at.localeCompare(b.at),
    );
    return {
      now: now.toISOString(),
      doctor: { fullName: doctor.fullName, staffNo: doctor.staffNo },
      counts: {
        newReports: reports.length,
        openCases: cases.length,
        onHold: new Set(memberIds.filter(onHold)).size,
        questions: queue.reduce((sum, item) => sum + item.questions, 0),
        reportsThisMonth,
      },
      queue,
    };
  }

  async cases(actor: Actor, { state, cursor, limit }: CaseQuery): Promise<CasePage> {
    const { db, club, now, today } = await this.load(actor);
    const rows = await db.medicalCase.findMany({
      where: { status: state },
      include: medicalDetails.case,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    const shown = rows.slice(0, limit);
    const { onHold } = await clearancesAt(
      db,
      shown.map((row) => row.memberId),
      now,
    );
    await logRead(db, actor, 'medical_list', undefined, { cases: shown.map(({ id }) => id) });
    return {
      items: shown.map((row) => caseItem(row, onHold, today, club.timezone)),
      next: rows.length > limit ? (shown.at(-1)?.id ?? null) : null,
    };
  }

  async report(actor: Actor, id: string): Promise<InjuryReport> {
    const { db, now } = await this.load(actor);
    const row = await db.injuryReport.findFirst({ where: { id }, include: medicalDetails.report });
    if (!row) throw new AppError('NOT_FOUND', 'This report does not exist.');
    const { onHold } = await clearancesAt(db, [row.player.memberId], now);
    await logRead(db, actor, 'injury_report', id);
    return reportView(row, onHold);
  }

  /** Opens the case for a report. Asking twice gives the same case. */
  async start(actor: Actor, reportId: string): Promise<MedicalCase> {
    const { db, doctor, now } = await this.load(actor);
    const report = await db.injuryReport.findFirst({
      where: { id: reportId },
      include: { player: true },
    });
    if (!report) throw new AppError('NOT_FOUND', 'This report does not exist.');
    const id = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, actor.clubId);
      const found = await tx.medicalCase.findFirst({
        where: { injuryReportId: reportId, clubId: actor.clubId },
      });
      if (found) return found.id;
      const created = await tx.medicalCase.create({
        data: {
          clubId: actor.clubId,
          memberId: report.player.memberId,
          injuryReportId: reportId,
          doctorId: doctor.id,
          createdAt: now,
        },
      });
      await tx.injuryReport.update({ where: { id: reportId }, data: { status: 'IN_REVIEW' } });
      await this.audit(tx, actor, 'CASE_OPENED', created.id);
      return created.id;
    });
    return this.get(actor, id);
  }

  async get(actor: Actor, id: string): Promise<MedicalCase> {
    const { db, club, now, today } = await this.load(actor);
    const row = await this.find(db, id);
    const [clearances, earlier, files] = await Promise.all([
      clearancesAt(db, [row.memberId], now),
      db.medicalCase.findMany({
        where: { memberId: row.memberId, id: { not: id } },
        include: { injuryReport: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 20,
      }),
      this.files.ofCase(actor.clubId, id),
    ]);
    await logRead(db, actor, 'medical_case', id);
    const report = row.injuryReport;
    const plan = sentPlan(row);
    const draft = row.recoveryPlans.find(({ sentAt }) => sentAt === null);
    return {
      id,
      now: now.toISOString(),
      today,
      stage: stageOf(row, today, club.timezone),
      openedAt: row.createdAt.toISOString(),
      closedAt: row.closedAt?.toISOString() ?? null,
      player: casePlayer(row, today),
      report: report && reportView(report, clearances.onHold),
      diagnosis: row.diagnosis,
      severity: row.severity,
      clearance: {
        status: clearances.onHold(row.memberId) ? 'MEDICAL_HOLD' : 'CLEARED',
        at: clearances.of(row.memberId)?.effectiveAt.toISOString() ?? null,
      },
      history: earlier.map((one) => ({
        id: one.id,
        diagnosis: one.diagnosis,
        openedAt: one.createdAt.toISOString(),
        closedAt: one.closedAt?.toISOString() ?? null,
        sameArea:
          !!report &&
          one.injuryReport?.bodyArea === report.bodyArea &&
          one.injuryReport.side === report.side,
      })),
      draft: draft ? planView(draft) : null,
      plan: plan && {
        ...planView(plan),
        id: plan.id,
        sentAt: (plan.sentAt as Date).toISOString(),
        sentBy: plan.doctor.fullName,
        readBy: plan.recoveryAcknowledgements.map(({ user, acknowledgedAt }) => ({
          name: user.member?.fullName ?? '',
          at: acknowledgedAt.toISOString(),
        })),
      },
      questions: row.questions.map(questionView),
      files,
    };
  }

  /** Fixed steps for the hurt area. The player gets nothing until the doctor sends a plan. */
  async suggestion(actor: Actor, id: string): Promise<PlanSuggestion> {
    const { report, history, severity, today } = await this.get(actor, id);
    if (!report) {
      throw new AppError('CONFLICT', 'There is no injury report to base a suggestion on.');
    }
    const injury = {
      bodyArea: report.bodyArea,
      side: report.side,
      severity,
      repeat: history.some(({ sameArea }) => sameArea),
      today,
    };
    return { points: suggestionPoints(injury), plan: suggestPlan(injury) };
  }

  async diagnose(actor: Actor, id: string, input: SaveDiagnosisInput): Promise<MedicalCase> {
    const { db } = await this.load(actor);
    await this.find(db, id);
    await db.medicalCase.update({ where: { id }, data: input });
    await this.audit(this.prisma.unscoped, actor, 'DIAGNOSIS_SAVED', id);
    return this.get(actor, id);
  }

  /** Keeps the one draft of a case. The player can't see it. */
  async saveDraft(actor: Actor, id: string, input: PlanDraft): Promise<MedicalCase> {
    await this.writePlan(actor, id, input, null);
    return this.get(actor, id);
  }

  /** A sent plan never changes. Sending again gives the player a new one to read and confirm. */
  async sendPlan(actor: Actor, id: string, input: PlanDraft): Promise<MedicalCase> {
    const { doctor, now } = await this.load(actor);
    const row = await this.writePlan(actor, id, input, now);
    await this.notices.tellPlayer(actor.clubId, row.memberId, {
      type: 'RECOVERY_PLAN',
      title: 'Your recovery plan is ready',
      parentTitle: (name) => `${name}’s recovery plan is ready`,
      body: `${doctor.fullName} sent it. Tap to read and confirm`,
    });
    return this.get(actor, id);
  }

  /** The doctor decides who may train. Clearing a player also closes the case. */
  async setClearance(actor: Actor, id: string, status: ClearanceStatus): Promise<MedicalCase> {
    const { db, doctor, now } = await this.load(actor);
    const row = await this.find(db, id);
    const cleared = status === 'CLEARED';
    const { clubId } = actor;
    const outcome = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const [latest, current] = await Promise.all([
        tx.clearance.findFirst({
          where: { clubId, memberId: row.memberId },
          orderBy: [{ effectiveAt: 'desc' }, { id: 'desc' }],
        }),
        tx.medicalCase.findUniqueOrThrow({ where: { id } }),
      ]);
      const changed = (latest?.status ?? 'CLEARED') !== status;
      const moved = current.status !== (cleared ? 'CLOSED' : 'OPEN');
      if (!changed && !moved) return { changed, moved };
      if (changed) {
        await tx.clearance.create({
          data: {
            clubId,
            memberId: row.memberId,
            doctorId: doctor.id,
            injuryReportId: row.injuryReportId,
            status,
            effectiveAt: now,
          },
        });
      }
      await tx.medicalCase.update({
        where: { id },
        data: cleared ? { status: 'CLOSED', closedAt: now } : { status: 'OPEN', closedAt: null },
      });
      if (row.injuryReportId) {
        await tx.injuryReport.update({
          where: { id: row.injuryReportId },
          data: { status: cleared ? 'CLOSED' : 'IN_REVIEW' },
        });
      }
      await this.audit(tx, actor, cleared ? 'PLAYER_CLEARED' : 'PLAYER_ON_HOLD', id);
      return { changed, moved };
    });
    if (outcome.changed || outcome.moved) {
      await this.notices.tellPlayer(clubId, row.memberId, {
        type: 'MEDICAL',
        title: cleared ? 'You are cleared to train' : 'You are on medical hold',
        parentTitle: (name) =>
          cleared ? `${name} is cleared to train` : `${name} is on medical hold`,
        body: cleared
          ? `${doctor.fullName} says training can start again`
          : `No training until ${doctor.fullName} says so`,
      });
    }
    if (outcome.changed) await this.notices.tellCoaches(clubId, row.memberId, cleared);
    return this.get(actor, id);
  }

  async answer(actor: Actor, questionId: string, answer: string): Promise<void> {
    const { db, doctor, now } = await this.load(actor);
    const question = await db.recoveryQuestion.findFirst({
      where: { id: questionId },
      include: { medicalCase: true },
    });
    if (!question) throw new AppError('NOT_FOUND', 'This question does not exist.');
    const { count } = await db.recoveryQuestion.updateMany({
      where: { id: questionId, answeredAt: null },
      data: { answer, answeredById: doctor.id, answeredAt: now },
    });
    if (count === 0) throw new AppError('CONFLICT', 'This question was already answered.');
    await this.audit(this.prisma.unscoped, actor, 'QUESTION_ANSWERED', question.medicalCaseId);
    await this.notices.tellPlayer(actor.clubId, question.medicalCase.memberId, {
      type: 'MEDICAL',
      title: `${doctor.fullName} answered your question`,
      parentTitle: (name) => `${doctor.fullName} answered a question about ${name}`,
      body: 'Tap to read the answer',
    });
  }

  private async writePlan(actor: Actor, id: string, input: PlanDraft, sentAt: Date | null) {
    const { db, doctor, now } = await this.load(actor);
    const { clubId } = actor;
    const row = await this.find(db, id);
    await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      const { status, diagnosis } = await tx.medicalCase.findUniqueOrThrow({ where: { id } });
      if (status === 'CLOSED') {
        throw new AppError('CONFLICT', 'This case is closed. Set a medical hold to reopen it.');
      }
      if (sentAt && !diagnosis) {
        throw new AppError('CONFLICT', 'Save the diagnosis before you send the plan.');
      }
      const { sections, startsOn, returnOn, ...text } = input;
      const data = {
        ...text,
        sections,
        startsOn: new Date(startsOn),
        returnOn: returnOn && new Date(returnOn),
        sentAt,
        doctorId: doctor.id,
      };
      const draft = await tx.recoveryPlan.findFirst({ where: { medicalCaseId: id, sentAt: null } });
      if (draft) await tx.recoveryPlan.update({ where: { id: draft.id }, data });
      else {
        await tx.recoveryPlan.create({
          data: { ...data, clubId, medicalCaseId: id, createdAt: now },
        });
      }
      if (sentAt) await this.audit(tx, actor, 'RECOVERY_PLAN_SENT', id);
    });
    return row;
  }

  private async load(actor: Actor) {
    const db = this.prisma.forClub(actor.clubId);
    const [club, doctor] = await Promise.all([
      this.prisma.unscoped.club.findUniqueOrThrow({ where: { id: actor.clubId } }),
      db.staff.findFirst({ where: { userId: actor.userId, role: 'DOCTOR', deletedAt: null } }),
    ]);
    if (!doctor) throw new AppError('NOT_FOUND', 'This login has no doctor record.');
    const now = this.clock.now();
    return { db, club, doctor, now, today: todayIn(club.timezone, now) };
  }

  private async find(db: ReturnType<Database['forClub']>, id: string): Promise<CaseRow> {
    const row = await db.medicalCase.findFirst({ where: { id }, include: medicalDetails.case });
    if (!row) throw new AppError('NOT_FOUND', 'This case does not exist.');
    return row;
  }

  private audit(tx: Tx, { clubId, userId }: Actor, action: string, entityId: string) {
    return tx.auditLog.create({
      data: { clubId, actorId: userId, action, entity: 'medical_case', entityId },
    });
  }
}
