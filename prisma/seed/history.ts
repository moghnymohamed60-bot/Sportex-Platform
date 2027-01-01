import { randomUUID } from 'node:crypto';
import { addDays, zonedToUtc } from '../../src/lib/time.ts';
import type { Prisma, PrismaClient } from '../../src/generated/mysql/client.ts';

const egp = (amount: number) => amount * 100;
const HOUR = 3_600_000;
const FIRST = '2025-01-01';
/** The days from 1 December belong to the screens of the design. */
const LAST = '2026-11-30';

/** The same numbers on every computer, so the reports of the demo club never change. */
function dice(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
}

/** How busy the courts are, by month: quiet in January and in the heat of August. */
const BUSY = [1, 2, 2, 2, 2, 3, 3, 1, 2, 3, 3, 2];
const TRIPS = [
  ['Fayoum Desert Day', 'Fayoum', '2025-03-14', 500, 9],
  ['Alexandria Spring Trip', 'Alexandria', '2025-05-16', 420, 12],
  ['North Coast Weekend', 'North Coast', '2025-07-11', 1400, 10],
  ['Siwa Oasis Weekend', 'Siwa', '2025-10-24', 1900, 7],
  ['Fayoum Desert Day', 'Fayoum', '2026-03-13', 550, 11],
  ['Ismailia Canal Day', 'Ismailia', '2026-05-15', 380, 8],
  ['North Coast Weekend', 'North Coast', '2026-07-10', 1600, 13],
  ['Siwa Oasis Weekend', 'Siwa', '2026-10-23', 2100, 9],
] as const;

/**
 * Almost two years of payments, so that the monthly, quarterly and annual reports have something
 * to compare. Only members without a login have them: the demo accounts show what the design shows.
 */
export async function seedHistory(
  tx: PrismaClient,
  { clubId, members, planId }: { clubId: string; members: string[]; planId: string },
) {
  const roll = dice(2026);
  const member = () => members[roll(members.length)] as string;
  const payments: Prisma.PaymentCreateManyInput[] = [];
  const refunds: Prisma.RefundCreateManyInput[] = [];
  const pay = (row: {
    memberId: string;
    purpose: Prisma.PaymentCreateManyInput['purpose'];
    description: string;
    amountPiastres: number;
    paidAt: Date;
    /** Courts and trips are paid online only. */
    online?: boolean;
    bookingId?: string;
    tripBookingId?: string;
    renewalId?: string;
  }) => {
    const { online, ...rest } = row;
    const id = randomUUID();
    const chance = roll(10);
    const method = chance < 6 ? 'CARD' : chance < 8 || online ? 'WALLET' : 'AT_CLUB';
    const key = `seed-history-${payments.length + 1}`;
    payments.push({
      id,
      clubId,
      ...rest,
      method,
      provider: method === 'AT_CLUB' ? 'club' : 'mock',
      providerRef: method === 'AT_CLUB' ? null : key,
      idempotencyKey: key,
      status: 'SUCCEEDED',
      createdAt: row.paidAt,
    });
    return id;
  };

  const courts = await tx.court.findMany({ where: { clubId }, orderBy: { name: 'asc' } });
  const bookings: Prisma.BookingCreateManyInput[] = [];
  const slots: Prisma.BookingSlotCreateManyInput[] = [];
  for (let day = FIRST; day <= LAST; day = addDays(day, 1)) {
    const busy = (BUSY[Number(day.slice(5, 7)) - 1] ?? 1) + (day < '2026' ? 0 : roll(2));
    // One game on a court each evening at most, so no hour can be taken twice.
    const free = [...courts];
    for (let count = 0; count < Math.min(busy, courts.length); count++) {
      const [court] = free.splice(roll(free.length), 1);
      if (!court) break;
      const id = randomUUID();
      const startsAt = zonedToUtc(day, `${16 + roll(6)}:00`);
      const paidAt = new Date(+startsAt - (3 + roll(4)) * 24 * HOUR);
      const memberId = member();
      const fate = roll(20);
      const cancelled = fate < 2;
      // Early enough for the whole deposit, or so late that the club keeps it.
      const cancelledAt = cancelled ? new Date(+startsAt - (fate === 0 ? 48 : 2) * HOUR) : null;
      bookings.push({
        id,
        clubId,
        courtId: court.id,
        memberId,
        status: cancelled ? 'CANCELLED' : 'CONFIRMED',
        startsAt,
        endsAt: new Date(+startsAt + HOUR),
        hours: [startsAt.toISOString()],
        pricePiastres: court.pricePiastres,
        depositPiastres: court.depositPiastres,
        cancelledAt,
        reviewedAt: paidAt,
        createdAt: paidAt,
      });
      if (!cancelled)
        slots.push({ clubId, bookingId: id, courtId: court.id, startsAt, createdAt: paidAt });
      const paymentId = pay({
        memberId,
        purpose: 'BOOKING',
        description: `${court.name} deposit`,
        amountPiastres: court.depositPiastres,
        paidAt,
        online: true,
        bookingId: id,
      });
      if (cancelledAt && fate === 0) {
        refunds.push({
          clubId,
          paymentId,
          amountPiastres: court.depositPiastres,
          reason: 'Booking cancelled',
          providerRef: `seed-refund-${refunds.length + 1}`,
          status: 'SUCCEEDED',
          createdAt: cancelledAt,
        });
      }
    }
  }

  // Fees of every month: the academy outside the summer break, the gym and visitors.
  for (let month = FIRST; month <= LAST; month = addDays(month, 32).slice(0, 8) + '01') {
    const later = month >= '2026';
    const summer = ['07', '08'].includes(month.slice(5, 7));
    const on = () => zonedToUtc(addDays(month, roll(26)), `${10 + roll(9)}:00`);
    for (const [index, memberId] of members.entries()) {
      if (!summer || index % 3 === 0)
        pay({
          memberId,
          purpose: 'ACADEMY',
          description: 'Basketball U16 academy fee',
          amountPiastres: egp(later ? 900 : 800),
          paidAt: on(),
        });
      if (roll(3) === 0)
        pay({
          memberId,
          purpose: 'GYM',
          description: 'Gym subscription',
          amountPiastres: egp(later ? 600 : 550),
          paidAt: on(),
        });
    }
    for (let count = roll(4) + (later ? 2 : 1); count > 0; count--)
      pay({
        memberId: member(),
        purpose: 'VISITOR',
        description: 'Visitor invitation',
        amountPiastres: egp(150),
        paidAt: on(),
      });
  }

  const renewals: Prisma.RenewalCreateManyInput[] = [];
  const memberships: Prisma.MembershipCreateManyInput[] = [];
  const utc = (day: string) => new Date(`${day}T00:00:00Z`);
  const renew = (memberId: string, start: string, price: number) => {
    const id = randomUUID();
    const completedAt = zonedToUtc(addDays(start, -1 - roll(20)), '13:00');
    const amountPiastres = egp(price);
    renewals.push({ id, clubId, memberId, amountPiastres, completedAt, createdAt: completedAt });
    pay({
      memberId,
      purpose: 'RENEWAL',
      description: 'Annual membership renewal',
      amountPiastres,
      paidAt: completedAt,
      renewalId: id,
    });
    return id;
  };
  const current: [memberId: string, renewalId: string][] = [];
  for (const memberId of members) {
    for (const year of [2024, 2025]) {
      const start = `${year}-12-01`;
      memberships.push({
        clubId,
        memberId,
        planId,
        startsOn: utc(start),
        endsOn: utc(`${year + 1}-11-30`),
        status: 'EXPIRED',
        renewalId: renew(memberId, start, year === 2024 ? 1300 : 1400),
        createdAt: utc(start),
      });
    }
    current.push([memberId, renew(memberId, '2026-12-01', 1500)]);
  }

  const trips: Prisma.TripCreateManyInput[] = [];
  const seats: Prisma.TripBookingCreateManyInput[] = [];
  const passengers: Prisma.TripPassengerCreateManyInput[] = [];
  for (const [title, city, date, price, wanted] of TRIPS) {
    const tripId = randomUUID();
    const long = title.includes('Weekend');
    trips.push({
      id: tripId,
      clubId,
      title,
      city,
      summary: `A club trip to ${city}`,
      included: ['Round-trip air-conditioned coach'],
      gallery: [],
      meetingPoint: 'Club main gate',
      startsAt: zonedToUtc(date, '07:00'),
      endsAt: zonedToUtc(addDays(date, long ? 2 : 0), '21:00'),
      pricePiastres: egp(price),
      capacity: 22,
      status: 'COMPLETED',
    });
    for (const [index, memberId] of members.slice(0, wanted).entries()) {
      const id = randomUUID();
      const paidAt = zonedToUtc(addDays(date, -8 - roll(30)), '12:00');
      seats.push({
        id,
        clubId,
        tripId,
        memberId,
        reference: `TRP-${date.slice(2, 4)}${date.slice(5).replace('-', '')}-${String(index + 1).padStart(4, '0')}`,
        people: 1,
        totalPiastres: egp(price),
        status: 'CONFIRMED',
        createdAt: paidAt,
      });
      passengers.push({ clubId, tripBookingId: id, memberId, seatOnTripId: tripId });
      pay({
        memberId,
        purpose: 'TRIP',
        description: title,
        amountPiastres: egp(price),
        paidAt,
        online: true,
        tripBookingId: id,
      });
    }
  }

  await tx.booking.createMany({ data: bookings });
  await tx.bookingSlot.createMany({ data: slots });
  await tx.renewal.createMany({ data: renewals });
  await tx.membership.createMany({ data: memberships });
  for (const [memberId, renewalId] of current)
    await tx.membership.updateMany({
      where: { clubId, memberId, status: 'ACTIVE' },
      data: { renewalId },
    });
  await tx.trip.createMany({ data: trips });
  await tx.tripBooking.createMany({ data: seats });
  await tx.tripPassenger.createMany({ data: passengers });
  await tx.payment.createMany({ data: payments });
  await tx.refund.createMany({ data: refunds });
}
