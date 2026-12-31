import { z } from 'zod';

const day = z.iso.date();
const instant = z.iso.datetime();

export const periodSchema = z
  .object({ from: day, to: day })
  .refine(({ from, to }) => from <= to, { path: ['to'], message: 'This is before the first day.' });
export const injurySummaryQuerySchema = z.object({
  from: day.optional(),
  to: day.optional(),
  team: z.uuid().optional(),
});
/** Totals of each team. It never holds a name or a diagnosis. */
export const injurySummarySchema = z.object({
  scope: z.string().nullable(),
  rows: z.array(
    z.object({
      team: z.string(),
      injuries: z.number(),
      recovered: z.number(),
      open: z.number(),
      /** The share of the players who may train today. */
      availability: z.number(),
    }),
  ),
});
export const sentReportSchema = z.object({
  id: z.string(),
  startsOn: day,
  endsOn: day,
  sentAt: instant,
  by: z.string(),
  scope: z.string().nullable(),
});
export const injuryReportPageSchema = injurySummarySchema.extend({
  today: day,
  from: day,
  to: day,
  teams: z.array(z.object({ id: z.string(), name: z.string() })),
  sent: z.array(sentReportSchema),
});
export const sendInjurySummarySchema = z
  .object({ from: day, to: day, team: z.uuid().optional() })
  .refine(({ from, to }) => from <= to, { path: ['to'], message: 'This is before the first day.' });

/** What a report about the whole club can hold. */
export const reportParts = ['MEMBERS', 'REVENUE', 'ATTENDANCE', 'VISITORS'] as const;
const purposes = z.enum(['BOOKING', 'RENEWAL', 'TRIP', 'VISITOR', 'ACADEMY', 'GYM']);
/** A part that was left out is null. */
export const operationsSchema = z.object({
  sport: z.string().nullable(),
  members: z.object({ joined: z.number(), active: z.number() }).nullable(),
  /** Payments that arrived, less the money given back. */
  revenue: z.array(z.object({ purpose: purposes, piastres: z.number() })).nullable(),
  attendance: z
    .object({ sessions: z.number(), attended: z.number(), total: z.number() })
    .nullable(),
  visitors: z.object({ admitted: z.number(), denied: z.number() }).nullable(),
});
export const operationsQuerySchema = z.object({
  from: day.optional(),
  to: day.optional(),
  sport: z.uuid().optional(),
});
export const saveReportSchema = z
  .object({
    from: day,
    to: day,
    sport: z.uuid().optional(),
    parts: z.array(z.enum(reportParts)).min(1, 'Choose what the report holds.'),
  })
  .refine(({ from, to }) => from <= to, { path: ['to'], message: 'This is before the first day.' });
const reportKinds = z.enum(['CLUB_OPERATIONS', 'INJURY_SUMMARY']);
export const adminReportsSchema = z.object({
  today: day,
  from: day,
  to: day,
  sports: z.array(z.object({ id: z.string(), name: z.string() })),
  preview: operationsSchema,
  /** The newest first. */
  reports: z.array(sentReportSchema.extend({ kind: reportKinds, opened: z.boolean() })),
});
export const adminReportSchema = sentReportSchema.extend({
  kind: reportKinds,
  operations: operationsSchema.nullable(),
  injuries: injurySummarySchema.nullable(),
});

export type ReportPart = (typeof reportParts)[number];
export type Operations = z.infer<typeof operationsSchema>;
export type OperationsQuery = z.infer<typeof operationsQuerySchema>;
export type SaveReportInput = z.infer<typeof saveReportSchema>;
export type AdminReports = z.infer<typeof adminReportsSchema>;
export type AdminReport = z.infer<typeof adminReportSchema>;
export type InjurySummary = z.infer<typeof injurySummarySchema>;
export type InjurySummaryQuery = z.infer<typeof injurySummaryQuerySchema>;
export type InjuryReportPage = z.infer<typeof injuryReportPageSchema>;
export type SendInjurySummaryInput = z.infer<typeof sendInjurySummarySchema>;
