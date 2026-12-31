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

export type InjurySummary = z.infer<typeof injurySummarySchema>;
export type InjurySummaryQuery = z.infer<typeof injurySummaryQuerySchema>;
export type InjuryReportPage = z.infer<typeof injuryReportPageSchema>;
export type SendInjurySummaryInput = z.infer<typeof sendInjurySummarySchema>;
