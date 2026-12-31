import { z } from 'zod';
import { announcementSchema, imageField } from './member';

const day = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const instant = z.iso.datetime();
const name = z.string().trim().min(2, 'Write a name.').max(100);
const money = z.number().int().min(0).max(100_000_00);
const memberType = z.enum(['MAIN', 'AFFILIATE']);

export const requestKinds = [
  'REGISTRATION',
  'VISITOR',
  'SWITCH',
  'RENEWAL',
  'EQUIPMENT',
  'BOOKING',
  'REPORT',
  'PLAN',
] as const;
export const adminOverviewSchema = z.object({
  now: instant,
  admin: z.object({ fullName: z.string(), staffNo: z.string() }),
  activeMembers: z.number(),
  waiting: z.record(z.enum(requestKinds), z.number()),
  /** The oldest requests first. */
  requests: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(requestKinds),
      title: z.string(),
      from: z.string(),
      at: instant,
      /** The page where it is answered. */
      link: z.string(),
    }),
  ),
  today: z.array(
    z.object({ id: z.string(), at: instant, title: z.string(), place: z.string().nullable() }),
  ),
});

/** Renewals that wait for money at the club's desk. */
export const deskRenewalSchema = z.object({
  id: z.string(),
  paidBy: z.string(),
  memberNo: z.string(),
  people: z.array(
    z.object({ fullName: z.string(), type: memberType, plan: z.string(), endsOn: day.nullable() }),
  ),
  amountPiastres: z.number(),
  requestedAt: instant,
});
export const deskRenewalsSchema = z.object({ items: z.array(deskRenewalSchema) });

export const saveCourtSchema = z
  .object({
    name,
    sport: name,
    surface: name,
    players: z.number().int().min(2).max(30),
    /** Both are for one hour. */
    pricePiastres: money.min(1, 'Set a price.'),
    depositPiastres: money.min(1, 'Set a deposit.'),
    opensHour: z.number().int().min(0).max(23),
    closesHour: z.number().int().min(1).max(24),
    isActive: z.boolean(),
    imageId: z.string().max(100).nullable().default(null),
  })
  .refine((court) => court.closesHour > court.opensHour, {
    path: ['closesHour'],
    message: 'The court closes before it opens.',
  })
  .refine((court) => court.depositPiastres <= court.pricePiastres, {
    path: ['depositPiastres'],
    message: 'The deposit is more than the price.',
  });
export const adminCourtSchema = z.object({
  id: z.string(),
  name: z.string(),
  sport: z.string(),
  surface: z.string(),
  players: z.number(),
  pricePiastres: z.number(),
  depositPiastres: z.number(),
  opensHour: z.number(),
  closesHour: z.number(),
  isActive: z.boolean(),
  upcoming: z.number(),
  ...imageField,
});
export const adminCourtsSchema = z.object({ items: z.array(adminCourtSchema) });

export const savePlanSchema = z.object({
  name,
  memberType,
  months: z.number().int().min(1).max(60),
  pricePiastres: money.min(1, 'Set a price.'),
  isActive: z.boolean(),
});
export const adminPlanSchema = savePlanSchema.extend({ id: z.string() });
export const adminPlansSchema = z.object({ items: z.array(adminPlanSchema) });

export const saveTripSchema = z
  .object({
    title: name,
    city: name,
    summary: z.string().trim().min(10, 'Describe the trip.').max(2000),
    /** Club time. */
    startDay: day,
    startTime: time,
    endDay: day,
    endTime: time,
    meetingPoint: name,
    included: z.array(z.string().trim().min(1).max(100)).max(15),
    pricePiastres: money.min(1, 'Set a price.'),
    capacity: z.number().int().min(1).max(500),
    /** Members see open trips only. */
    open: z.boolean(),
    imageId: z.string().max(100).nullable().default(null),
  })
  .refine((trip) => `${trip.endDay}T${trip.endTime}` > `${trip.startDay}T${trip.startTime}`, {
    path: ['endDay'],
    message: 'The trip ends before it starts.',
  });
export const adminTripSchema = z.object({
  id: z.string(),
  title: z.string(),
  city: z.string(),
  summary: z.string(),
  startsAt: instant,
  endsAt: instant,
  meetingPoint: z.string(),
  included: z.array(z.string()),
  pricePiastres: z.number(),
  capacity: z.number(),
  taken: z.number(),
  status: z.enum(['DRAFT', 'OPEN', 'CANCELLED', 'COMPLETED']),
  ...imageField,
});
export const adminTripsSchema = z.object({ now: instant, items: z.array(adminTripSchema) });

export const postNewsSchema = z
  .object({
    title: z.string().trim().min(3, 'Write a title.').max(150),
    body: z.string().trim().min(10, 'Write a message.').max(5000),
    tag: z.string().trim().max(30).optional(),
    /** For an event, in club time. */
    eventDay: day.optional(),
    eventTime: time.optional(),
    eventPlace: z.string().trim().max(100).optional(),
    imageId: z.string().max(100).nullable().default(null),
  })
  .refine((news) => !news.eventDay === !news.eventTime, {
    path: ['eventTime'],
    message: 'An event needs a day and a time.',
  });
export const postedNewsSchema = z.object({ news: announcementSchema, told: z.number() });

export const denyVisitorSchema = z.object({
  code: z.string().trim().min(1).max(100),
  reason: z.string().trim().min(3, 'Say why.').max(200),
});
export const gateEntrySchema = z.object({
  id: z.string(),
  at: instant,
  visitor: z.string(),
  host: z.string(),
  admitted: z.boolean(),
  reason: z.string().nullable(),
});
export const gateEntriesSchema = z.object({ items: z.array(gateEntrySchema) });

export type RequestKind = (typeof requestKinds)[number];
export type AdminOverview = z.infer<typeof adminOverviewSchema>;
export type DeskRenewal = z.infer<typeof deskRenewalSchema>;
export type AdminCourt = z.infer<typeof adminCourtSchema>;
export type SaveCourtInput = z.infer<typeof saveCourtSchema>;
export type AdminPlan = z.infer<typeof adminPlanSchema>;
export type SavePlanInput = z.infer<typeof savePlanSchema>;
export type AdminTrip = z.infer<typeof adminTripSchema>;
export type SaveTripInput = z.infer<typeof saveTripSchema>;
export type PostNewsInput = z.infer<typeof postNewsSchema>;
export type PostedNews = z.infer<typeof postedNewsSchema>;
export type DenyVisitorInput = z.infer<typeof denyVisitorSchema>;
export type GateEntry = z.infer<typeof gateEntrySchema>;
