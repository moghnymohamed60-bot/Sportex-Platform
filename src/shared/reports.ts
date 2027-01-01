import { z } from 'zod';
import { periodQuerySchema } from './period';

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
export const reportParts = [
  ...(['MEMBERS', 'REVENUE', 'BOOKINGS', 'SPORTS', 'TRIPS'] as const),
  ...(['ATTENDANCE', 'VISITORS', 'EQUIPMENT'] as const),
] as const;
/** The figures without the parts that are not wanted. */
export const onlyParts = (all: Operations, parts: readonly ReportPart[]): Operations => {
  const has = (part: ReportPart) => parts.includes(part);
  return {
    sport: all.sport,
    members: has('MEMBERS') ? all.members : null,
    revenue: has('REVENUE') ? all.revenue : null,
    bookings: has('BOOKINGS') ? all.bookings : null,
    sports: has('SPORTS') ? all.sports : null,
    trips: has('TRIPS') ? all.trips : null,
    attendance: has('ATTENDANCE') ? all.attendance : null,
    visitors: has('VISITORS') ? all.visitors : null,
    equipment: has('EQUIPMENT') ? all.equipment : null,
  };
};
const purposes = z.enum(['BOOKING', 'RENEWAL', 'TRIP', 'VISITOR', 'ACADEMY', 'GYM']);
/** A part that was left out is null. Reports that were saved before a part existed don't have it. */
export const operationsSchema = z.object({
  sport: z.string().nullable(),
  members: z
    .object({
      joined: z.number(),
      active: z.number(),
      /** Memberships that were paid for in the period. */
      renewed: z.number().optional(),
      /** Affiliates who became Main members. */
      switched: z.number().optional(),
    })
    .nullable(),
  /** Payments that arrived, less the money given back. */
  revenue: z.array(z.object({ purpose: purposes, piastres: z.number() })).nullable(),
  attendance: z
    .object({
      sessions: z.number(),
      attended: z.number(),
      total: z.number(),
      matches: z.number().optional(),
    })
    .nullable(),
  visitors: z
    .object({ admitted: z.number(), denied: z.number(), invited: z.number().optional() })
    .nullable(),
  /** Games on the courts that members rent, by the day they are played. */
  bookings: z
    .array(
      z.object({
        court: z.string(),
        bookings: z.number(),
        hours: z.number(),
        /** The hours the court was open. */
        open: z.number(),
        cancelled: z.number(),
      }),
    )
    .nullable()
    .default(null),
  /** Registrations by the day they were asked for, and the players of each sport. */
  sports: z
    .array(
      z.object({
        sport: z.string(),
        requests: z.number(),
        approved: z.number(),
        waiting: z.number(),
        joined: z.number(),
        left: z.number(),
        /** At the end of the period. */
        players: z.number(),
      }),
    )
    .nullable()
    .default(null),
  /** Seats by the day they were booked. */
  trips: z
    .array(
      z.object({
        trip: z.string(),
        startsOn: day,
        bookings: z.number(),
        people: z.number(),
        cancelled: z.number(),
        /** Everybody who has a seat now. */
        taken: z.number(),
        capacity: z.number(),
      }),
    )
    .nullable()
    .default(null),
  equipment: z
    .object({ requests: z.number(), confirmed: z.number(), ordered: z.number() })
    .nullable()
    .default(null),
});
export const operationsQuerySchema = z.object({
  ...periodQuerySchema.shape,
  /** Any other days, when no period is given. */
  from: day.optional(),
  to: day.optional(),
  sport: z.uuid().optional(),
});
/** True when the office asked for days that are not a month, a quarter or a year. */
export const isOtherDays = ({ by, from, to }: OperationsQuery) => !by && Boolean(from ?? to);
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
  /** The same figures of the days before. */
  before: operationsSchema.extend({ from: day, to: day }),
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
