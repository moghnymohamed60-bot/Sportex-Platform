import { z } from 'zod';
import { paymentAttemptSchema, paymentMethods } from './booking';
import { imageField } from './member';

const instant = z.string();
const HOUR = 60 * 60_000;

/** A trip is paid back in full until this long before it leaves. */
export const tripRefundHours = 48;
/** The most people one member can book for at once. */
export const maxPassengers = 10;

export const tripSchema = z.object({
  id: z.string(),
  title: z.string(),
  city: z.string(),
  ...imageField,
  startsAt: instant,
  endsAt: instant,
  pricePiastres: z.number(),
  seatsLeft: z.number(),
  /** This member's own booking for the trip. */
  bookingId: z.string().nullable(),
  /** This member has a seat, also when somebody else booked it. */
  going: z.boolean(),
});
export const tripListSchema = z.object({ now: instant, items: z.array(tripSchema) });
export const tripDetailsSchema = tripSchema.extend({
  now: instant,
  summary: z.string(),
  meetingPoint: z.string(),
  included: z.array(z.string()),
  /** More photos of the place. */
  gallery: z.array(z.string()),
  /** Member numbers from this member's family that already have a seat. */
  seated: z.array(z.string()),
});

export const passengerSchema = z.object({ memberNo: z.string(), name: z.string() });
export const findPassengerSchema = z.object({ number: z.string().trim().min(1).max(20) });

export const createTripBookingSchema = z.object({
  /** Member numbers. The person who books can leave themselves out. */
  passengers: z.array(z.string().trim().min(1).max(20)).min(1).max(maxPassengers),
  method: z.enum(paymentMethods),
});

export const tripBookingSchema = z.object({
  id: z.string(),
  now: instant,
  reference: z.string(),
  status: z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED']),
  trip: tripSchema.omit({ bookingId: true, going: true, seatsLeft: true }).extend({
    meetingPoint: z.string(),
  }),
  passengers: z.array(passengerSchema),
  totalPiastres: z.number(),
  /** The newest attempt. */
  payment: paymentAttemptSchema.nullable(),
  canCancel: z.boolean(),
  /** What cancelling now would give back. */
  refundPiastres: z.number(),
  refund: z
    .object({ amountPiastres: z.number(), status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED']) })
    .nullable(),
});

export function tripRefundable(times: { startsAt: Date; now: Date }): boolean {
  return times.startsAt.getTime() - times.now.getTime() >= tripRefundHours * HOUR;
}

export type Trip = z.infer<typeof tripSchema>;
export type TripList = z.infer<typeof tripListSchema>;
export type TripDetails = z.infer<typeof tripDetailsSchema>;
export type Passenger = z.infer<typeof passengerSchema>;
export type FindPassengerInput = z.infer<typeof findPassengerSchema>;
export type CreateTripBookingInput = z.infer<typeof createTripBookingSchema>;
export type TripBooking = z.infer<typeof tripBookingSchema>;
