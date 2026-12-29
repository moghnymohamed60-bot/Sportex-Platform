import { z } from 'zod';
import { pageQuerySchema, photoFields } from './member';

const instant = z.string();
const HOUR = 60 * 60_000;

/** Courts can be booked for today and the next six days. */
export const bookingDays = 7;
/** An unpaid court is kept this long. */
export const holdMinutes = 10;
export const paymentMethods = ['CARD', 'WALLET'] as const;
export const paymentPurposes = ['ACADEMY', 'RENEWAL', 'GYM', 'BOOKING', 'TRIP', 'VISITOR'] as const;
const paymentStatuses = ['PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const;

export const courtSchema = z.object({
  id: z.string(),
  name: z.string(),
  sport: z.string(),
  surface: z.string(),
  ...photoFields,
  players: z.number(),
  /** Both are for one hour. */
  pricePiastres: z.number(),
  depositPiastres: z.number(),
});

/** A booking that still looks for players. */
export const openGameSchema = z.object({
  bookingId: z.string(),
  courtName: z.string(),
  hours: z.array(instant),
  host: z.string(),
  spotsLeft: z.number(),
  mine: z.boolean(),
  joined: z.boolean(),
});

export const courtListSchema = z.object({
  now: instant,
  courts: z.array(courtSchema),
  openGames: z.array(openGameSchema),
});

export const courtTimesSchema = z.object({
  now: instant,
  court: courtSchema,
  days: z.array(
    z.object({
      day: z.string(),
      slots: z.array(z.object({ startsAt: instant, free: z.boolean() })),
    }),
  ),
});

/** Where the payment page sends the person back to. */
export const returnToSchema = z.enum(['app', 'web']);

export const createBookingSchema = z.object({
  courtId: z.string().min(1).max(36),
  hours: z.array(z.iso.datetime()).min(1).max(12),
  method: z.enum(paymentMethods),
  openSpots: z.number().int().min(0).max(30).default(0),
  returnTo: returnToSchema.default('app'),
});
export const payBookingSchema = z.object({
  method: z.enum(paymentMethods),
  returnTo: returnToSchema.default('app'),
});

/** One try to pay. */
export const paymentAttemptSchema = z.object({
  status: z.enum(paymentStatuses),
  method: z.enum([...paymentMethods, 'AT_CLUB']),
  failure: z.enum(['CARD_INVALID', 'PAYMENT_FAILED']).nullable(),
  /** The provider's page, while the payment is open. */
  checkoutUrl: z.string().nullable(),
});

export const bookingSchema = z.object({
  id: z.string(),
  now: instant,
  status: z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED']),
  court: courtSchema,
  /** The start of each booked hour, in order. */
  hours: z.array(instant),
  pricePiastres: z.number(),
  depositPiastres: z.number(),
  bookedBy: z.object({ fullName: z.string(), memberNo: z.string() }),
  openSpots: z.number(),
  joined: z.array(z.string()),
  /** The newest attempt. */
  payment: paymentAttemptSchema.nullable(),
  canCancel: z.boolean(),
  /** What cancelling now would give back. */
  refundPiastres: z.number(),
  refund: z
    .object({ amountPiastres: z.number(), status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED']) })
    .nullable(),
});

export const paymentSchema = z.object({
  id: z.string(),
  purpose: z.enum(paymentPurposes),
  description: z.string(),
  amountPiastres: z.number(),
  refundedPiastres: z.number(),
  paidAt: instant,
  bookingId: z.string().nullable(),
  tripBookingId: z.string().nullable(),
});
export const paymentPageSchema = z.object({
  items: z.array(paymentSchema),
  next: z.string().nullable(),
});
export const paymentSummarySchema = z.object({
  now: instant,
  fullName: z.string(),
  /** This month and the three before it, as YYYY-MM. Refunds are taken off. */
  months: z.array(z.object({ month: z.string(), totalPiastres: z.number() })),
  count: z.number(),
  purposes: z.array(z.object({ purpose: z.enum(paymentPurposes), totalPiastres: z.number() })),
  /** What is still to be paid at the club. */
  due: z.array(
    z.object({
      bookingId: z.string(),
      title: z.string(),
      hours: z.array(instant),
      amountPiastres: z.number(),
    }),
  ),
});
export const paymentQuerySchema = pageQuerySchema;

export const pushTokenSchema = z.object({
  token: z.string().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/),
  platform: z.enum(['ios', 'android']),
});

/**
 * The deposit comes back when a booking is cancelled within 10 minutes of paying,
 * or at least 24 hours before it starts.
 */
export function depositRefundable(times: { paidAt: Date; startsAt: Date; now: Date }): boolean {
  const sincePaid = times.now.getTime() - times.paidAt.getTime();
  const untilStart = times.startsAt.getTime() - times.now.getTime();
  return untilStart > 0 && (sincePaid <= holdMinutes * 60_000 || untilStart >= 24 * HOUR);
}

export type Court = z.infer<typeof courtSchema>;
export type OpenGame = z.infer<typeof openGameSchema>;
export type CourtList = z.infer<typeof courtListSchema>;
export type CourtTimes = z.infer<typeof courtTimesSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type PayBookingInput = z.infer<typeof payBookingSchema>;
export type PaymentAttempt = z.infer<typeof paymentAttemptSchema>;
export type Booking = z.infer<typeof bookingSchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type PaymentPage = z.infer<typeof paymentPageSchema>;
export type PaymentSummary = z.infer<typeof paymentSummarySchema>;
export type PaymentPurpose = (typeof paymentPurposes)[number];
export type PushTokenInput = z.infer<typeof pushTokenSchema>;
