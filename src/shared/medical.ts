import { z } from 'zod';
import { bodyAreas, bodySides, clearanceStatuses } from './coach';
import { documentFileTypes } from './membership';

const day = z.iso.date();
const instant = z.iso.datetime();
const line = z.string().trim().min(1).max(200);

const clearance = z.enum(clearanceStatuses);

/** The parts of a recovery plan, in the words that the player reads. */
export const planSectionsSchema = z.object({
  roadmap: z.array(z.object({ title: line, from: day, to: day.optional() })).max(6),
  treatment: z
    .array(
      z.object({
        title: line,
        note: line.optional(),
        timesPerDay: z.number().int().min(2).max(10).optional(),
        /** The task can't be ticked before this day. */
        unlocksOn: day.optional(),
      }),
    )
    .max(15),
  canDo: z.array(line).max(15),
  avoid: z.array(line).max(15),
  checkUp: z.object({ at: instant, place: line, note: line.optional() }).optional(),
  contactIf: z.array(line).max(10),
});
/** A plan that is still being written. */
export const planDraftSchema = z.object({
  title: z.string().trim().max(150),
  summary: z.string().trim().max(2000),
  startsOn: day,
  returnOn: day.nullable(),
  sections: planSectionsSchema,
});
/** What the player gets has to be complete enough to follow. */
export const planSchema = planDraftSchema
  .extend({
    title: z.string().trim().min(3, 'Write a title.').max(150),
    summary: z.string().trim().min(10, 'Explain the injury in simple words.').max(2000),
  })
  .superRefine(({ startsOn, returnOn, sections }, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    if (returnOn && returnOn < startsOn) issue(['returnOn'], 'This is before the first day.');
    if (!sections.roadmap.length) issue(['sections', 'roadmap'], 'Add at least one step.');
    if (!sections.treatment.length) issue(['sections', 'treatment'], 'Add at least one task.');
    sections.roadmap.forEach(({ from, to }, index) => {
      if (to && to < from) issue(['sections', 'roadmap', index], 'The step ends before it begins.');
    });
  });

export const caseStages = ['NEW', 'TREATMENT', 'RECOVERY', 'READY_TO_CLEAR', 'CLOSED'] as const;
const player = z.object({
  name: z.string(),
  memberNo: z.string(),
  shirtNo: z.number().nullable(),
  team: z.string().nullable(),
});
const injury = z.object({
  bodyArea: z.enum(bodyAreas),
  side: z.enum(bodySides).nullable(),
});
/** One line in the doctor's lists: a report nobody opened yet, or a case. */
export const caseItemSchema = z.object({
  reportId: z.string().nullable(),
  /** Null until the doctor starts the diagnosis. */
  caseId: z.string().nullable(),
  player,
  injury: injury.nullable(),
  diagnosis: z.string().nullable(),
  coach: z.string().nullable(),
  at: instant,
  stage: z.enum(caseStages),
  clearance,
  /** Questions from the player that wait for an answer. */
  questions: z.number(),
});
export const doctorDeskSchema = z.object({
  now: instant,
  doctor: z.object({ fullName: z.string(), staffNo: z.string() }),
  counts: z.object({
    newReports: z.number(),
    openCases: z.number(),
    onHold: z.number(),
    questions: z.number(),
    /** Injury summaries sent to the club's office. */
    reportsThisMonth: z.number(),
  }),
  /** What needs the doctor first comes first. */
  queue: z.array(caseItemSchema),
});
export const caseQuerySchema = z.object({
  state: z.enum(['OPEN', 'CLOSED']).default('OPEN'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const casePageSchema = z.object({
  items: z.array(caseItemSchema),
  next: z.string().nullable(),
});
export const injuryReportSchema = injury.extend({
  id: z.string(),
  caseId: z.string().nullable(),
  player,
  coach: z.string(),
  happenedAt: instant,
  sentAt: instant,
  /** The training or match in which it happened. */
  during: z.string().nullable(),
  painLevel: z.number(),
  description: z.string(),
  clearance,
});

const questionSchema = z.object({
  id: z.string(),
  askedBy: z.string(),
  askedAt: instant,
  question: z.string(),
  answer: z.string().nullable(),
  answeredBy: z.string().nullable(),
  answeredAt: instant.nullable(),
});
const medicalFileSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  at: instant,
  by: z.string(),
  /** Works for an hour or two. */
  url: z.string(),
});
const sentPlanSchema = planDraftSchema.extend({
  id: z.string(),
  sentAt: instant,
  sentBy: z.string(),
  readBy: z.array(z.object({ name: z.string(), at: instant })),
});
export const medicalCaseSchema = z.object({
  id: z.string(),
  now: instant,
  today: day,
  stage: z.enum(caseStages),
  openedAt: instant,
  closedAt: instant.nullable(),
  player: player.extend({ age: z.number() }),
  report: injuryReportSchema.nullable(),
  diagnosis: z.string().nullable(),
  severity: z.string().nullable(),
  clearance: z.object({ status: clearance, at: instant.nullable() }),
  /** Earlier cases of this player, newest first. */
  history: z.array(
    z.object({
      id: z.string(),
      diagnosis: z.string().nullable(),
      openedAt: instant,
      closedAt: instant.nullable(),
      sameArea: z.boolean(),
    }),
  ),
  draft: planDraftSchema.nullable(),
  /** The plan the player reads now. */
  plan: sentPlanSchema.nullable(),
  questions: z.array(questionSchema),
  files: z.array(medicalFileSchema),
});
/** What the club's standard steps for this area propose. The doctor decides. */
export const planSuggestionSchema = z.object({
  points: z.object({ returnOn: day, treatment: z.array(z.string()), check: z.string() }),
  plan: planDraftSchema,
});
export const uploadMedicalFileSchema = z.object({
  fileName: z.string().trim().min(1).max(150),
  contentType: z.enum(documentFileTypes),
});
export const severities = ['Mild', 'Moderate', 'Severe'] as const;
export const saveDiagnosisSchema = z.object({
  diagnosis: z.string().trim().min(3, 'Write the diagnosis.').max(150),
  severity: z.enum(severities),
});
export const setClearanceSchema = z.object({ status: clearance });
export const answerSchema = z.object({
  answer: z.string().trim().min(2, 'Write an answer.').max(2000),
});

/** What the player and the parent of a player under 18 read. */
export const recoverySchema = z.object({
  now: instant,
  today: day,
  /** Everybody whose recovery this person may read. */
  people: z.array(z.object({ memberId: z.string(), fullName: z.string(), you: z.boolean() })),
  memberId: z.string(),
  clearance: z.object({ status: clearance, at: instant.nullable() }),
  /** A report or a case is open and the doctor has not sent a plan yet. */
  waiting: z.boolean(),
  doctor: z.object({ fullName: z.string(), title: z.string().nullable() }).nullable(),
  plan: planDraftSchema
    .extend({
      id: z.string(),
      sentAt: instant,
      diagnosis: z.string().nullable(),
      severity: z.string().nullable(),
      checkedAt: instant,
      happened: z.object({ at: instant, during: z.string().nullable() }).nullable(),
      acknowledgedAt: instant.nullable(),
      /** How often each task was done today, in the order of `sections.treatment`. */
      done: z.array(z.number()),
      questions: z.array(questionSchema),
    })
    .nullable(),
  past: z.array(
    z.object({
      id: z.string(),
      diagnosis: z.string(),
      doctor: z.string(),
      openedAt: instant,
      closedAt: instant,
    }),
  ),
});
export const recoveryQuerySchema = z.object({ member: z.uuid().optional() });
export const taskDoneSchema = z.object({ done: z.number().int().min(0).max(10) });
export const askDoctorSchema = z.object({
  question: z.string().trim().min(3, 'Write your question.').max(1000),
});

export type PlanSections = z.infer<typeof planSectionsSchema>;
export type PlanDraft = z.infer<typeof planDraftSchema>;
export type CaseStage = (typeof caseStages)[number];
export type CaseItem = z.infer<typeof caseItemSchema>;
export type CaseQuery = z.infer<typeof caseQuerySchema>;
export type CasePage = z.infer<typeof casePageSchema>;
export type DoctorDesk = z.infer<typeof doctorDeskSchema>;
export type InjuryReport = z.infer<typeof injuryReportSchema>;
export type MedicalCase = z.infer<typeof medicalCaseSchema>;
export type MedicalFileView = z.infer<typeof medicalFileSchema>;
export type PlanSuggestion = z.infer<typeof planSuggestionSchema>;
export type UploadMedicalFileInput = z.infer<typeof uploadMedicalFileSchema>;
export type CaseQuestion = z.infer<typeof questionSchema>;
export type SaveDiagnosisInput = z.infer<typeof saveDiagnosisSchema>;
export type ClearanceStatus = (typeof clearanceStatuses)[number];
export type Recovery = z.infer<typeof recoverySchema>;
export type RecoveryPlan = NonNullable<Recovery['plan']>;

/** One more tick, or none again once the task is complete for the day. */
export const nextDone = (task: { timesPerDay?: number }, done: number) =>
  done >= (task.timesPerDay ?? 1) ? 0 : done + 1;

export function caseStage(state: {
  closed: boolean;
  /** The check-up day of the plan that was sent. */
  plan: { checkUpDay: string | null; returnOn: string | null } | null;
  today: string;
}): CaseStage {
  if (state.closed) return 'CLOSED';
  if (!state.plan) return 'TREATMENT';
  const due = state.plan.checkUpDay ?? state.plan.returnOn;
  return due && due <= state.today ? 'READY_TO_CLEAR' : 'RECOVERY';
}
