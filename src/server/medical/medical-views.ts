import {
  ageOn,
  caseStage,
  type CaseItem,
  type CaseQuestion,
  type InjuryReport,
  planSectionsSchema,
  type PlanDraft,
  shortTeamName,
  todayIn,
} from '@/shared';
import type { Actor } from '../auth/actor';
import type { Prisma, RecoveryPlan } from '../../generated/mysql/client';
import { isoDay } from '../member/member-context';

const teamName = { include: { sport: true } } as const;
const reportInclude = {
  player: { include: { member: true, team: teamName } },
  coach: true,
  session: true,
  medicalCase: true,
} as const satisfies Prisma.InjuryReportInclude;
const questionInclude = {
  askedBy: { include: { member: true } },
  answeredBy: true,
} as const satisfies Prisma.RecoveryQuestionInclude;
const caseInclude = {
  injuryReport: { include: reportInclude },
  member: {
    include: { teamPlayers: { where: { leftOn: null }, include: { team: teamName } } },
  },
  recoveryPlans: {
    orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
    include: {
      doctor: true,
      recoveryAcknowledgements: { include: { user: { include: { member: true } } } },
    },
  },
  questions: { orderBy: { id: 'asc' }, include: questionInclude },
} as const satisfies Prisma.MedicalCaseInclude;

export const medicalDetails = {
  report: reportInclude,
  case: caseInclude,
  question: questionInclude,
};
export type ReportRow = Prisma.InjuryReportGetPayload<{ include: typeof reportInclude }>;
export type CaseRow = Prisma.MedicalCaseGetPayload<{ include: typeof caseInclude }>;
type QuestionRow = Prisma.RecoveryQuestionGetPayload<{ include: typeof questionInclude }>;
type Hold = (memberId: string) => boolean;

const teamText = (team: { name: string; sport: { name: string } }) =>
  `${team.sport.name} ${shortTeamName(team.name)}`;
const holdText = (hold: boolean) => (hold ? ('MEDICAL_HOLD' as const) : ('CLEARED' as const));

export function planView(row: RecoveryPlan): PlanDraft {
  return {
    title: row.title,
    summary: row.summary,
    startsOn: isoDay(row.startsOn),
    returnOn: row.returnOn && isoDay(row.returnOn),
    sections: planSectionsSchema.parse(row.sections),
  };
}
export const sentPlan = (row: { recoveryPlans: CaseRow['recoveryPlans'] }) =>
  row.recoveryPlans.find((plan) => plan.sentAt !== null) ?? null;

export function stageOf(row: CaseRow, today: string, timeZone: string) {
  const plan = sentPlan(row);
  const view = plan && planView(plan);
  return caseStage({
    closed: row.status === 'CLOSED',
    plan: view && {
      checkUpDay: view.sections.checkUp
        ? todayIn(timeZone, new Date(view.sections.checkUp.at))
        : null,
      returnOn: view.returnOn,
    },
    today,
  });
}

const reportPlayer = ({ player }: ReportRow) => ({
  name: player.member.fullName,
  memberNo: player.member.membershipNo,
  shirtNo: player.shirtNo,
  team: teamText(player.team),
});
export function casePlayer(row: CaseRow, today: string) {
  const [player] = row.member.teamPlayers;
  const shown = row.injuryReport
    ? reportPlayer(row.injuryReport)
    : {
        name: row.member.fullName,
        memberNo: row.member.membershipNo,
        shirtNo: player?.shirtNo ?? null,
        team: player ? teamText(player.team) : null,
      };
  return { ...shown, age: ageOn(today, isoDay(row.member.birthDate)) };
}

export function reportView(row: ReportRow, onHold: Hold): InjuryReport {
  return {
    id: row.id,
    caseId: row.medicalCase?.id ?? null,
    player: reportPlayer(row),
    coach: row.coach.fullName,
    bodyArea: row.bodyArea as InjuryReport['bodyArea'],
    side: row.side,
    happenedAt: row.happenedAt.toISOString(),
    sentAt: row.createdAt.toISOString(),
    during: row.session?.title ?? null,
    painLevel: row.painLevel,
    description: row.description,
    clearance: holdText(onHold(row.player.memberId)),
  };
}
export function reportItem(row: ReportRow, onHold: Hold): CaseItem {
  const { bodyArea, side, coach, player, clearance, happenedAt } = reportView(row, onHold);
  return {
    reportId: row.id,
    caseId: null,
    player,
    injury: { bodyArea, side },
    diagnosis: null,
    coach,
    at: happenedAt,
    stage: 'NEW',
    clearance,
    questions: 0,
  };
}
export function caseItem(row: CaseRow, onHold: Hold, today: string, timeZone: string): CaseItem {
  const report = row.injuryReport && reportItem(row.injuryReport, onHold);
  const { age: _age, ...player } = casePlayer(row, today);
  return {
    reportId: row.injuryReportId,
    caseId: row.id,
    player,
    injury: report?.injury ?? null,
    diagnosis: row.diagnosis,
    coach: report?.coach ?? null,
    at: report?.at ?? row.createdAt.toISOString(),
    stage: stageOf(row, today, timeZone),
    clearance: holdText(onHold(row.memberId)),
    questions: row.questions.filter((question) => !question.answeredAt).length,
  };
}

export const questionView = (row: QuestionRow): CaseQuestion => ({
  id: row.id,
  askedBy: row.askedBy.member?.fullName ?? '',
  askedAt: row.createdAt.toISOString(),
  question: row.question,
  answer: row.answer,
  answeredBy: row.answeredBy?.fullName ?? null,
  answeredAt: row.answeredAt?.toISOString() ?? null,
});

/** Every read of medical data leaves a line, with who read it and whose case it was. */
export function logRead(
  db: { auditLog: { create(args: { data: Prisma.AuditLogUncheckedCreateInput }): unknown } },
  actor: Actor,
  entity: 'injury_report' | 'medical_case' | 'recovery_plan' | 'medical_list',
  entityId?: string,
  detail?: Prisma.InputJsonValue,
) {
  return db.auditLog.create({
    data: {
      clubId: actor.clubId,
      actorId: actor.userId,
      action: 'MEDICAL_READ',
      entity,
      entityId,
      detail,
    },
  }) as Promise<unknown>;
}
