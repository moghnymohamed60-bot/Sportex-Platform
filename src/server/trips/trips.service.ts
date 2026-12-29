import {
  holdMinutes,
  todayIn,
  tripRefundable,
  type CreateTripBookingInput,
  type FindPassengerInput,
  type Passenger,
  type PayBookingInput,
  type TripBooking,
  type TripDetails,
  type TripList,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import { lockClub, nextReference } from '../db/numbering';
import type { Member, Payment, Prisma, Trip as TripRow } from '../generated/db/client';
import { MemberContext } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';
import { attemptView, type PaidHandler, PaymentsService } from '../payments/payments.service';
import { Database } from '../db/database';
import { StorageService } from '../storage/storage.service';
import { createLogger } from '../logger';

type Tx = Prisma.TransactionClient;

const details = {
  trip: true,
  member: true,
  payments: { orderBy: { id: 'desc' }, include: { refunds: true } },
  passengers: { orderBy: { id: 'asc' }, include: { member: true } },
} as const satisfies Prisma.TripBookingInclude;
type Details = Prisma.TripBookingGetPayload<{ include: typeof details }>;

const holdsSeats = {
  status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
} satisfies Prisma.TripBookingWhereInput;
const withSeats = { tripBookings: { where: holdsSeats } } satisfies Prisma.TripInclude;

/** The payment that counts. A second one for the same booking has been refunded. */
const paidOf = ({ payments }: Details) =>
  payments.find(({ status, refunds }) => status === 'SUCCEEDED' && refunds.length === 0);

export class TripsService
  implements PaidHandler, OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = createLogger(TripsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly payments: PaymentsService,
    private readonly notifier: NotifierService,
    private readonly storage: StorageService,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    this.payments.handle('TRIP', this);
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.releaseExpired().catch((error: unknown) =>
        this.logger.error('Releasing unpaid seats failed', (error as Error).stack),
      );
    }, 60_000);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async list(actor: Actor): Promise<TripList> {
    await this.releaseExpired();
    const now = this.clock.now();
    const { db, member } = await this.context.load(actor);
    const [trips, seats] = await Promise.all([
      db.trip.findMany({
        where: { status: 'OPEN', deletedAt: null, startsAt: { gt: now } },
        include: withSeats,
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      }),
      this.seatsOf(actor, member.id),
    ]);
    return {
      now: now.toISOString(),
      items: await Promise.all(trips.map((trip) => this.trip(trip, member.id, seats))),
    };
  }

  async details(actor: Actor, id: string): Promise<TripDetails> {
    await this.releaseExpired();
    const { db, member, people } = await this.context.circle(actor);
    const trip = await db.trip.findFirst({
      // A trip that has left stays open to read, because old notices link to it.
      where: { id, status: { not: 'DRAFT' }, deletedAt: null },
      include: withSeats,
    });
    if (!trip) throw noTrip();
    const seated = await db.tripPassenger.findMany({
      where: {
        ...seatTaken(id, member.id),
        memberId: { in: people.map((person) => person.member.id) },
      },
      include: { member: true },
    });
    return {
      ...(await this.trip(trip, member.id, await this.seatsOf(actor, member.id))),
      now: this.clock.now().toISOString(),
      summary: trip.summary,
      meetingPoint: trip.meetingPoint,
      included: trip.included as string[],
      seated: seated.map((passenger) => passenger.member.membershipNo),
    };
  }

  async findPassenger(
    actor: Actor,
    tripId: string,
    { number }: FindPassengerInput,
  ): Promise<Passenger> {
    await this.releaseExpired();
    const { db, member, people } = await this.context.circle(actor);
    await this.openTrip(db, tripId);
    const found = await db.member.findFirst({ where: { membershipNo: number, deletedAt: null } });
    if (!found) throw noMember(number);
    const seat = { ...seatTaken(tripId, member.id), memberId: found.id };
    if (await db.tripPassenger.findFirst({ where: seat })) {
      throw alreadyGoing(number);
    }
    return passengerView(found, new Set(people.map((person) => person.member.id)));
  }

  /** Holds the seats and opens a payment. The booking counts once the payment succeeds. */
  async book(
    actor: Actor,
    tripId: string,
    input: CreateTripBookingInput,
    key: string,
  ): Promise<TripBooking> {
    const { db, club, member } = await this.context.load(actor);
    const idempotencyKey = `${member.id}:${key}`;
    const repeated = await db.payment.findFirst({ where: { idempotencyKey } });
    if (repeated?.tripBookingId) return this.get(actor, repeated.tripBookingId);

    await this.openTrip(db, tripId);
    const numbers = [...new Set(input.passengers)];
    const found = await db.member.findMany({
      where: { membershipNo: { in: numbers }, deletedAt: null },
    });
    const passengers = numbers.map((number) => {
      const passenger = found.find(({ membershipNo }) => membershipNo === number);
      if (!passenger) throw noMember(number);
      return passenger;
    });
    await this.releaseExpired();

    const { clubId } = actor;
    const { payment, isNew } = await this.prisma.unscoped.$transaction(async (tx) => {
      await lockClub(tx, clubId);
      // The same request may have arrived twice and been first in line for the lock.
      const same = await tx.payment.findFirst({ where: { idempotencyKey } });
      if (same) return { payment: same, isNew: false };
      // The club may have changed or cancelled the trip since it was shown.
      const trip = await tx.trip.findFirst({ where: { ...this.bookable(tripId), clubId } });
      if (!trip) throw notBookable();
      // An older try of this member for the same trip must not keep its own seats from them.
      const older = await tx.tripBooking.findMany({
        where: { ...unpaid, memberId: member.id, tripId },
        select: { id: true },
      });
      for (const { id } of older) await expire(tx, id);
      const seated = await tx.tripPassenger.findFirst({
        where: { seatOnTripId: tripId, memberId: { in: passengers.map(({ id }) => id) } },
        include: { member: true },
      });
      if (seated) throw alreadyGoing(seated.member.membershipNo);
      const left = await this.seatsLeft(tx, trip);
      if (passengers.length > left) {
        throw new AppError(
          'TRIP_FULL',
          left > 0 ? `Only ${left} seats are left on this trip.` : 'This trip is full.',
        );
      }
      const day = todayIn(club.timezone, trip.startsAt).slice(5).replace('-', '');
      const last = await tx.tripBooking.findFirst({
        where: { clubId, reference: { startsWith: `TRP-${day}-` } },
        orderBy: { reference: 'desc' },
      });
      const booking = await tx.tripBooking.create({
        data: {
          clubId,
          tripId,
          memberId: member.id,
          reference: nextReference(`TRP-${day}-`, last?.reference),
          people: passengers.length,
          totalPiastres: trip.pricePiastres * passengers.length,
          holdExpiresAt: new Date(Date.now() + holdMinutes * 60_000),
          passengers: {
            create: passengers.map(({ id }) => ({ clubId, memberId: id, seatOnTripId: tripId })),
          },
        },
      });
      return {
        payment: await this.addPayment(tx, { ...booking, trip }, input.method, idempotencyKey),
        isNew: true,
      };
    });
    if (isNew) await this.open(actor, payment, input.returnTo);
    return this.get(actor, payment.tripBookingId as string);
  }

  /** Another try for seats that are still held. */
  async pay(actor: Actor, id: string, input: PayBookingInput, key: string): Promise<TripBooking> {
    await this.releaseExpired();
    const { db, member } = await this.context.load(actor);
    const booking = await db.tripBooking.findFirst({
      where: { id, memberId: member.id },
      include: { trip: true },
    });
    if (!booking) throw noBooking();
    const idempotencyKey = `${member.id}:${key}`;
    if (await db.payment.findFirst({ where: { idempotencyKey, tripBookingId: id } })) {
      return this.get(actor, id);
    }
    if (booking.status === 'CONFIRMED') return this.get(actor, id);
    if (booking.status !== 'PENDING_PAYMENT') {
      throw new AppError('CONFLICT', 'These seats are no longer held for you.');
    }
    const payment = await this.addPayment(
      this.prisma.unscoped,
      booking,
      input.method,
      idempotencyKey,
    );
    await this.open(actor, payment, input.returnTo);
    return this.get(actor, id);
  }

  async get(actor: Actor, id: string): Promise<TripBooking> {
    await this.releaseExpired();
    const { booking, circle } = await this.own(actor, id);
    return this.view(booking, circle);
  }

  async cancel(actor: Actor, id: string): Promise<TripBooking> {
    const { booking, circle } = await this.own(actor, id);
    if (booking.status === 'CANCELLED') return this.view(booking, circle);
    if (!this.canCancel(booking)) {
      throw new AppError('CONFLICT', 'This booking can no longer be cancelled.');
    }
    await this.cancelRow(booking);
    return this.get(actor, id);
  }

  /** Used when an account closes. */
  async cancelUpcoming(actor: Actor): Promise<void> {
    const { db, member } = await this.context.load(actor);
    const upcoming = await db.tripBooking.findMany({
      where: { memberId: member.id, ...holdsSeats, trip: { startsAt: { gt: this.clock.now() } } },
      include: details,
    });
    for (const booking of upcoming) await this.cancelRow(booking);
  }

  /** Frees seats whose payment never came. */
  async releaseExpired(): Promise<void> {
    const due = await this.prisma.unscoped.tripBooking.findMany({
      where: { ...unpaid, holdExpiresAt: { lte: new Date() } },
      select: { id: true },
    });
    for (const { id } of due) {
      await this.prisma.unscoped.$transaction((tx) => expire(tx, id));
    }
  }

  async paid(tx: Tx, payment: Payment): Promise<boolean> {
    const id = payment.tripBookingId as string;
    const confirm = (status: 'PENDING_PAYMENT' | 'EXPIRED') =>
      tx.tripBooking.updateMany({
        where: { id, status },
        data: { status: 'CONFIRMED', holdExpiresAt: null },
      });
    if ((await confirm('PENDING_PAYMENT')).count) return true;
    // The money came after the hold ended. It still counts when the seats are free.
    await lockClub(tx, payment.clubId);
    const booking = await tx.tripBooking.findUniqueOrThrow({
      where: { id },
      include: { trip: true, passengers: true },
    });
    const { trip } = booking;
    if (booking.status !== 'EXPIRED' || trip.status !== 'OPEN') return false;
    if (trip.startsAt <= this.clock.now()) return false;
    if ((await this.seatsLeft(tx, trip)) < booking.people) return false;
    const memberId = { in: booking.passengers.map((passenger) => passenger.memberId) };
    if (await tx.tripPassenger.findFirst({ where: { seatOnTripId: trip.id, memberId } })) {
      return false;
    }
    await tx.tripPassenger.updateMany({
      where: { tripBookingId: id },
      data: { seatOnTripId: trip.id },
    });
    return (await confirm('EXPIRED')).count === 1;
  }

  async afterPaid(payment: Payment, accepted: boolean): Promise<void> {
    const booking = await this.prisma.unscoped.tripBooking.findUniqueOrThrow({
      where: { id: payment.tripBookingId as string },
      include: details,
    });
    const body = await this.label(booking);
    if (booking.member.userId) {
      await this.notifier.send({
        clubId: booking.clubId,
        userId: booking.member.userId,
        type: accepted ? 'TRIP' : 'PAYMENT',
        title: accepted ? 'Trip booking confirmed' : 'Your payment is on its way back',
        body,
        deepLink: `/trips/booking/${booking.id}`,
      });
    }
    if (accepted) {
      await this.tellPassengers(booking, `${booking.member.fullName} booked you a trip`, body);
    }
  }

  /** The club called the trip off. New bookings are already refused at this point. */
  async cancelAll(clubId: string, tripId: string): Promise<void> {
    const waiting = () =>
      this.prisma.forClub(clubId).tripBooking.findMany({
        where: { tripId, ...holdsSeats },
        include: details,
      });
    // A payment can land while the list is worked through, so it is read again.
    for (let rows = await waiting(); rows.length > 0; rows = await waiting()) {
      for (const booking of rows) await this.cancelRow(booking, true).catch(ignoreConflict);
    }
  }

  /** The club moved the trip to another day or hour. */
  async tellMoved(clubId: string, tripId: string): Promise<void> {
    const rows = await this.prisma.forClub(clubId).tripBooking.findMany({
      where: { tripId, status: 'CONFIRMED' },
      include: details,
    });
    for (const booking of rows) {
      const body = await this.label(booking);
      await this.tellBooker(booking, 'Your trip has a new time', body);
      await this.tellPassengers(booking, 'Your trip has a new time', body);
    }
  }

  private async cancelRow(booking: Details, byClub = false) {
    const paid = paidOf(booking);
    const refund = paid && (byClub || this.refundable(booking) > 0);
    const cancelled = await this.prisma.unscoped.$transaction(async (tx) => {
      // The status is part of the condition, so a payment that lands now is not lost.
      const { count } = await tx.tripBooking.updateMany({
        where: { id: booking.id, status: booking.status },
        data: { status: 'CANCELLED', cancelledAt: this.clock.now(), holdExpiresAt: null },
      });
      if (count === 0) return false;
      await freeSeats(tx, booking.id);
      if (refund)
        await this.payments.addRefund(
          tx,
          paid,
          byClub ? 'Cancelled by the club' : 'Cancelled by the member',
        );
      return true;
    });
    if (!cancelled) {
      throw new AppError('CONFLICT', 'This booking has just changed. Please look again.');
    }
    if (refund) await this.payments.refundDue(paid.id);
    if (booking.status !== 'CONFIRMED') return;
    const body = await this.label(booking);
    if (byClub) {
      await this.tellBooker(
        booking,
        'The club cancelled your trip',
        `${body}. You get a full refund`,
      );
      await this.tellPassengers(booking, 'The club cancelled your trip', body);
      return;
    }
    await this.tellBooker(booking, 'Trip booking cancelled', body);
    await this.tellPassengers(booking, `${booking.member.fullName} cancelled your trip`, body);
  }

  private async tellBooker(booking: Details, title: string, body: string) {
    if (!booking.member.userId) return;
    await this.notifier.send({
      clubId: booking.clubId,
      userId: booking.member.userId,
      type: 'TRIP',
      title,
      body,
      deepLink: `/trips/booking/${booking.id}`,
    });
  }

  private async tellPassengers(booking: Details, title: string, body: string) {
    for (const { member } of booking.passengers) {
      if (!member.userId || member.id === booking.memberId) continue;
      await this.notifier.send({
        clubId: booking.clubId,
        userId: member.userId,
        type: 'TRIP',
        title,
        body,
        deepLink: `/trips/${booking.tripId}`,
      });
    }
  }

  private addPayment(
    tx: Tx,
    booking: {
      id: string;
      clubId: string;
      memberId: string;
      totalPiastres: number;
      trip: { title: string };
    },
    method: 'CARD' | 'WALLET',
    idempotencyKey: string,
  ) {
    return tx.payment.create({
      data: {
        clubId: booking.clubId,
        memberId: booking.memberId,
        tripBookingId: booking.id,
        purpose: 'TRIP',
        description: booking.trip.title,
        amountPiastres: booking.totalPiastres,
        method,
        provider: this.payments.provider.name,
        idempotencyKey,
      },
    });
  }

  private async open(actor: Actor, payment: Payment, returnTo: 'app' | 'web') {
    await this.payments.open(payment, await this.context.customer(actor), returnTo);
  }

  private async openTrip(db: Awaited<ReturnType<MemberContext['load']>>['db'], id: string) {
    if (!(await db.trip.findFirst({ where: this.bookable(id) }))) throw notBookable();
  }

  private bookable(id: string) {
    return { id, status: 'OPEN' as const, deletedAt: null, startsAt: { gt: this.clock.now() } };
  }

  private async seatsLeft(tx: Tx, trip: TripRow) {
    // A locking read sees bookings that were saved after this transaction began.
    // MariaDB has no FOR SHARE. MySQL knows this older form as well.
    const [row] = await tx.$queryRaw<{ taken: unknown }[]>`
      SELECT COALESCE(SUM(people), 0) AS taken FROM trip_bookings
      WHERE trip_id = ${trip.id} AND status IN ('PENDING_PAYMENT', 'CONFIRMED') LOCK IN SHARE MODE`;
    return trip.capacity - Number(row?.taken ?? 0);
  }

  /** The trips on which this member has a confirmed seat. */
  private async seatsOf(actor: Actor, memberId: string) {
    const rows = await this.prisma.forClub(actor.clubId).tripPassenger.findMany({
      where: { memberId, seatOnTripId: { not: null }, tripBooking: { status: 'CONFIRMED' } },
      select: { seatOnTripId: true },
    });
    return new Set(rows.map(({ seatOnTripId }) => seatOnTripId));
  }

  private async own(actor: Actor, id: string) {
    const { db, member, people } = await this.context.circle(actor);
    const booking = await db.tripBooking.findFirst({
      where: { id, memberId: member.id },
      include: details,
    });
    if (!booking) throw noBooking();
    return { booking, circle: new Set(people.map((person) => person.member.id)) };
  }

  private async trip(
    trip: Prisma.TripGetPayload<{ include: typeof withSeats }>,
    memberId: string,
    seats: Set<string | null>,
  ) {
    const taken = trip.tripBookings.reduce((sum, { people }) => sum + people, 0);
    const mine = trip.tripBookings.findLast(
      (booking) => booking.memberId === memberId && booking.status === 'CONFIRMED',
    );
    return {
      ...(await this.summary(trip)),
      seatsLeft: Math.max(0, trip.capacity - taken),
      bookingId: mine?.id ?? null,
      going: seats.has(trip.id),
    };
  }

  private async summary(trip: TripRow) {
    return {
      id: trip.id,
      title: trip.title,
      city: trip.city,
      ...(await this.storage.photo(trip)),
      startsAt: trip.startsAt.toISOString(),
      endsAt: trip.endsAt.toISOString(),
      pricePiastres: trip.pricePiastres,
    };
  }

  private canCancel(booking: { status: string; trip: { startsAt: Date } }) {
    return (
      ['PENDING_PAYMENT', 'CONFIRMED'].includes(booking.status) &&
      booking.trip.startsAt > this.clock.now()
    );
  }

  private refundable(booking: Details): number {
    const paid = paidOf(booking);
    if (!paid || !this.canCancel(booking)) return 0;
    const times = { startsAt: booking.trip.startsAt, now: this.clock.now() };
    return tripRefundable(times) ? paid.amountPiastres : 0;
  }

  private async view(booking: Details, circle: Set<string>): Promise<TripBooking> {
    const payment =
      paidOf(booking) ??
      booking.payments.find(({ status }) => status === 'SUCCEEDED') ??
      booking.payments[0];
    const refund = booking.payments.flatMap(({ refunds }) => refunds)[0];
    return {
      id: booking.id,
      now: this.clock.now().toISOString(),
      reference: booking.reference ?? '',
      status: booking.status,
      trip: { ...(await this.summary(booking.trip)), meetingPoint: booking.trip.meetingPoint },
      passengers: booking.passengers.map(({ member }) => passengerView(member, circle)),
      totalPiastres: booking.totalPiastres,
      payment: payment ? attemptView(payment, booking.status === 'PENDING_PAYMENT') : null,
      canCancel: this.canCancel(booking),
      refundPiastres: this.refundable(booking),
      refund: refund ? { amountPiastres: refund.amountPiastres, status: refund.status } : null,
    };
  }

  /** "Alexandria Day Trip, Sat 12 Dec" */
  private async label(booking: { clubId: string; trip: TripRow }) {
    const { timezone } = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: booking.clubId },
    });
    const parts = new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: timezone,
    }).formatToParts(booking.trip.startsAt);
    const of = (type: string) => parts.find((part) => part.type === type)?.value;
    return `${booking.trip.title}, ${of('weekday')} ${of('day')} ${of('month')}`;
  }
}

/** The seats of a trip, without the unpaid ones of `booker`, which a new try replaces. */
const seatTaken = (tripId: string, booker: string) => ({
  seatOnTripId: tripId,
  tripBooking: { NOT: { memberId: booker, status: 'PENDING_PAYMENT' as const } },
});

const unpaid = { status: 'PENDING_PAYMENT' as const };

async function expire(tx: Tx, id: string) {
  const { count } = await tx.tripBooking.updateMany({
    where: { id, ...unpaid },
    data: { status: 'EXPIRED' },
  });
  if (count) await freeSeats(tx, id);
}

const freeSeats = (tx: Tx, tripBookingId: string) =>
  tx.tripPassenger.updateMany({ where: { tripBookingId }, data: { seatOnTripId: null } });

/** The full name only for the member's own family. For others "Omar K." is enough to check. */
function passengerView(member: Member, circle: Set<string>): Passenger {
  const [first = '', ...rest] = member.fullName.split(/\s+/);
  const initial = rest.at(-1)?.[0];
  return {
    memberNo: member.membershipNo,
    name: circle.has(member.id) || !initial ? member.fullName : `${first} ${initial}.`,
  };
}

function ignoreConflict(error: unknown) {
  if (!(error instanceof AppError) || error.code !== 'CONFLICT') throw error;
}

const notBookable = () => new AppError('NOT_FOUND', 'This trip can’t be booked any more.');
const noTrip = () => new AppError('NOT_FOUND', 'This trip does not exist.');
const noBooking = () => new AppError('NOT_FOUND', 'This booking does not exist.');
const noMember = (number: string) =>
  new AppError('NOT_FOUND', `No member has the number ${number}.`, { passengers: number });
const alreadyGoing = (number: string) =>
  new AppError('CONFLICT', `Member ${number} already has a seat on this trip.`, {
    passengers: number,
  });
