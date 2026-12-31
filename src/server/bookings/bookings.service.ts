import {
  addDays,
  bookingDays,
  depositRefundable,
  holdMinutes,
  todayIn,
  zonedToUtc,
  type Booking,
  type Court,
  type CourtList,
  type CourtTimes,
  type CreateBookingInput,
  type OpenGame,
  type PayBookingInput,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import {
  Prisma,
  type Court as CourtRow,
  type CourtOpeningHour,
  type Payment,
} from '../../generated/mysql/client';
import { MemberContext } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';
import { attemptView, type PaidHandler, PaymentsService } from '../payments/payments.service';
import { isTaken } from '../db/is-taken';
import { lockClub } from '../db/numbering';
import { Database } from '../db/database';
import { createLogger } from '../logger';

type Tx = Prisma.TransactionClient;

const HOUR = 60 * 60_000;
const OPEN_GAMES = 10;

const details = {
  court: true,
  member: true,
  payments: { orderBy: { id: 'desc' }, include: { refunds: true } },
  players: { orderBy: { id: 'asc' }, include: { member: true } },
} as const satisfies Prisma.BookingInclude;
type Details = Prisma.BookingGetPayload<{ include: typeof details }>;

const firstName = (name: string) => name.split(/\s+/)[0] ?? name;
const hoursOf = (booking: { hours: Prisma.JsonValue }) => booking.hours as string[];
/** The payment that counts. A second one for the same booking has been refunded. */
const depositOf = ({ payments }: Details) =>
  payments.find(({ status, refunds }) => status === 'SUCCEEDED' && refunds.length === 0);

export class BookingsService implements PaidHandler {
  private readonly logger = createLogger(BookingsService.name);

  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly payments: PaymentsService,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  async courts(actor: Actor): Promise<CourtList> {
    const now = this.clock.now();
    const { db, member } = await this.context.load(actor);
    const [courts, open] = await Promise.all([
      db.court.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      db.booking.findMany({
        where: { status: 'CONFIRMED', openSpots: { gt: 0 }, startsAt: { gt: now } },
        include: { court: true, member: true, players: true },
        orderBy: { startsAt: 'asc' },
        take: 50,
      }),
    ]);
    const games = open.map((booking): OpenGame => ({
      bookingId: booking.id,
      courtName: booking.court.name,
      hours: hoursOf(booking),
      host: firstName(booking.member.fullName),
      spotsLeft: booking.openSpots - booking.players.length,
      mine: booking.memberId === member.id,
      joined: booking.players.some((player) => player.memberId === member.id),
    }));
    return {
      now: now.toISOString(),
      courts: await Promise.all(courts.map((court) => this.court(court))),
      openGames: games
        .filter((game) => game.spotsLeft > 0 || game.mine || game.joined)
        .slice(0, OPEN_GAMES),
    };
  }

  async times(actor: Actor, courtId: string): Promise<CourtTimes> {
    await this.releaseExpired();
    const now = this.clock.now();
    const { db, club } = await this.context.load(actor);
    const court = await this.findCourt(db, courtId);
    const free = this.openHours(court.courtOpeningHours, club.timezone);
    const [taken, closed] = await Promise.all([
      db.bookingSlot.findMany({
        where: { courtId, startsAt: { gte: now } },
        select: { startsAt: true },
      }),
      db.maintenanceWindow.findMany({
        where: { courtId, cancelledAt: null, endsAt: { gt: now } },
        select: { startsAt: true, endsAt: true },
      }),
    ]);
    const booked = new Set(taken.map(({ startsAt }) => startsAt.toISOString()));
    const isFree = (hour: string) =>
      !booked.has(hour) &&
      !closed.some(
        ({ startsAt, endsAt }) => +startsAt < Date.parse(hour) + HOUR && +endsAt > Date.parse(hour),
      );
    return {
      now: now.toISOString(),
      court: await this.court(court),
      days: free.map(({ day, hours }) => ({
        day,
        slots: hours.map((startsAt) => ({ startsAt, free: isFree(startsAt) })),
      })),
    };
  }

  /** Holds the court and opens a payment. The booking counts once the payment succeeds. */
  async create(actor: Actor, input: CreateBookingInput, key: string): Promise<Booking> {
    const { db, club, member } = await this.context.load(actor);
    const idempotencyKey = `${member.id}:${key}`;
    const repeated = await db.payment.findFirst({ where: { idempotencyKey } });
    if (repeated?.bookingId) return this.get(actor, repeated.bookingId);

    const court = await this.findCourt(db, input.courtId);
    const hours = [...new Set(input.hours.map((hour) => new Date(hour).toISOString()))].sort();
    const day = this.openHours(court.courtOpeningHours, club.timezone).find((open) =>
      open.hours.includes(hours[0] as string),
    );
    if (!day || !hours.every((hour) => day.hours.includes(hour))) {
      throw new AppError('VALIDATION_FAILED', 'Choose open hours on one day.', {
        hours: 'closed',
      });
    }
    if (input.openSpots >= court.players) {
      throw new AppError('VALIDATION_FAILED', 'There are not that many places.', {
        openSpots: 'too many',
      });
    }
    await this.releaseExpired(member.id);

    const { clubId } = actor;
    let payment: Payment;
    try {
      payment = await this.prisma.unscoped.$transaction(async (tx) => {
        // The club may be closing the court for work at this moment.
        await lockClub(tx, clubId);
        if (await isClosed(tx, clubId, court.id, hours)) {
          throw new AppError('SLOT_TAKEN', 'The court is closed for maintenance at this time.');
        }
        const booking = await tx.booking.create({
          data: {
            clubId,
            courtId: court.id,
            memberId: member.id,
            startsAt: new Date(hours[0] as string),
            endsAt: new Date(Date.parse(hours.at(-1) as string) + HOUR),
            hours,
            openSpots: input.openSpots,
            pricePiastres: court.pricePiastres * hours.length,
            depositPiastres: court.depositPiastres * hours.length,
            holdExpiresAt: new Date(Date.now() + holdMinutes * 60_000),
          },
        });
        // The unique key on court and hour refuses the second of two people.
        await tx.bookingSlot.createMany({
          data: hours.map((startsAt) => ({
            clubId,
            bookingId: booking.id,
            courtId: court.id,
            startsAt,
          })),
        });
        return this.addPayment(tx, { ...booking, court }, input.method, idempotencyKey);
      });
    } catch (error) {
      if (!isTaken(error)) throw error;
      const same = await db.payment.findFirst({ where: { idempotencyKey } });
      if (same?.bookingId) return this.get(actor, same.bookingId);
      throw new AppError('SLOT_TAKEN', 'Somebody has just booked this time.');
    }
    await this.open(actor, payment);
    return this.get(actor, payment.bookingId as string);
  }

  /** Another try for a court that is still held. */
  async pay(actor: Actor, id: string, input: PayBookingInput, key: string): Promise<Booking> {
    await this.releaseExpired();
    const { db, member } = await this.context.load(actor);
    const booking = await db.booking.findFirst({
      where: { id, memberId: member.id },
      include: { court: true },
    });
    if (!booking) throw notFound();
    const idempotencyKey = `${member.id}:${key}`;
    if (await db.payment.findFirst({ where: { idempotencyKey, bookingId: id } })) {
      return this.get(actor, id);
    }
    if (booking.status === 'CONFIRMED') return this.get(actor, id);
    if (booking.status !== 'PENDING_PAYMENT') {
      throw new AppError('CONFLICT', 'This court is no longer held for you.');
    }
    const payment = await this.addPayment(
      this.prisma.unscoped,
      booking,
      input.method,
      idempotencyKey,
    );
    await this.open(actor, payment);
    return this.get(actor, id);
  }

  async get(actor: Actor, id: string): Promise<Booking> {
    await this.releaseExpired();
    const { db, member } = await this.context.load(actor);
    const booking = await db.booking.findFirst({
      where: { id, memberId: member.id },
      include: details,
    });
    if (!booking) throw notFound();
    return this.view(booking);
  }

  async cancel(actor: Actor, id: string): Promise<Booking> {
    const { db, member } = await this.context.load(actor);
    const booking = await db.booking.findFirst({
      where: { id, memberId: member.id },
      include: details,
    });
    if (!booking) throw notFound();
    if (booking.status === 'CANCELLED') return this.view(booking);
    if (!this.canCancel(booking)) {
      throw new AppError('CONFLICT', 'This booking can no longer be cancelled.');
    }
    await this.cancelRow(booking);
    return this.get(actor, id);
  }

  /** The club calls a booking off. All the money goes back, however close it is. */
  async cancelByClub(actor: Actor, id: string, reason: string): Promise<void> {
    const booking = await this.prisma
      .forClub(actor.clubId)
      .booking.findFirst({ where: { id }, include: details });
    if (!booking) throw notFound();
    if (!this.canCancel(booking)) {
      throw new AppError('CONFLICT', 'This booking can no longer be cancelled.');
    }
    await this.cancelRow(booking, reason);
    await this.prisma.unscoped.auditLog.create({
      data: {
        clubId: actor.clubId,
        actorId: actor.userId,
        action: 'BOOKING_CANCELLED_BY_CLUB',
        entity: 'booking',
        entityId: id,
        detail: { reason },
      },
    });
  }

  /** Used when an account closes. */
  async cancelUpcoming(actor: Actor) {
    const { db, member } = await this.context.load(actor);
    const upcoming = await db.booking.findMany({
      where: {
        memberId: member.id,
        status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
        startsAt: { gt: this.clock.now() },
      },
      include: details,
    });
    for (const booking of upcoming) await this.cancelRow(booking);
    await db.bookingPlayer.deleteMany({
      where: { memberId: member.id, booking: { startsAt: { gt: this.clock.now() } } },
    });
  }

  async join(actor: Actor, id: string): Promise<void> {
    const { member } = await this.context.load(actor);
    const { clubId } = actor;
    const booking = await this.prisma.unscoped.$transaction(async (tx) => {
      // The lock makes people who join at the same moment wait for each other.
      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} AND club_id = ${clubId} FOR UPDATE`;
      const found = await tx.booking.findFirst({
        where: { id, clubId, status: 'CONFIRMED', startsAt: { gt: this.clock.now() } },
        include: { players: true, member: true, court: true },
      });
      if (!found) throw notFound();
      if (found.memberId === member.id) {
        throw new AppError('CONFLICT', 'This is your own booking.');
      }
      if (found.players.some((player) => player.memberId === member.id)) return null;
      if (found.players.length >= found.openSpots) {
        throw new AppError('CONFLICT', 'The last place has just been taken.');
      }
      await tx.bookingPlayer.create({ data: { clubId, bookingId: id, memberId: member.id } });
      return found;
    });
    if (!booking?.member.userId) return;
    await this.notifier.send({
      clubId,
      userId: booking.member.userId,
      type: 'BOOKING',
      title: 'A player joined your game',
      body: `${member.fullName}, ${await this.label(booking)}`,
      deepLink: `/bookings/${id}`,
    });
  }

  async leave(actor: Actor, id: string): Promise<void> {
    const { db, member } = await this.context.load(actor);
    await db.bookingPlayer.deleteMany({
      where: {
        bookingId: id,
        memberId: member.id,
        booking: { startsAt: { gt: this.clock.now() } },
      },
    });
  }

  /** Frees courts whose payment never came, and any older unpaid court of `memberId`. */
  async releaseExpired(memberId?: string): Promise<void> {
    const unpaid = { status: 'PENDING_PAYMENT' as const };
    const due = await this.prisma.unscoped.booking.findMany({
      where: {
        ...unpaid,
        OR: [{ holdExpiresAt: { lte: new Date() } }, ...(memberId ? [{ memberId }] : [])],
      },
      select: { id: true },
    });
    for (const { id } of due) {
      await this.prisma.unscoped.$transaction(async (tx) => {
        const { count } = await tx.booking.updateMany({
          where: { id, ...unpaid },
          data: { status: 'EXPIRED' },
        });
        if (count) await tx.bookingSlot.deleteMany({ where: { bookingId: id } });
      });
    }
  }

  async paid(tx: Tx, payment: Payment): Promise<boolean> {
    const id = payment.bookingId as string;
    const confirm = (status: 'PENDING_PAYMENT' | 'EXPIRED') =>
      tx.booking.updateMany({
        where: { id, status },
        data: { status: 'CONFIRMED', holdExpiresAt: null },
      });
    if ((await confirm('PENDING_PAYMENT')).count) return true;
    const booking = await tx.booking.findUniqueOrThrow({ where: { id } });
    if (booking.status !== 'EXPIRED' || booking.startsAt <= this.clock.now()) return false;
    // The money came after the hold ended. The court still counts when it is free.
    const { clubId, courtId } = booking;
    const hours = hoursOf(booking);
    if (
      (await tx.bookingSlot.findFirst({ where: { courtId, startsAt: { in: hours } } })) ||
      (await isClosed(tx, clubId, courtId, hours))
    ) {
      return false;
    }
    await tx.bookingSlot.createMany({
      data: hours.map((startsAt) => ({ clubId, bookingId: id, courtId, startsAt })),
    });
    return (await confirm('EXPIRED')).count === 1;
  }

  async afterPaid(payment: Payment, accepted: boolean): Promise<void> {
    const booking = await this.prisma.unscoped.booking.findUniqueOrThrow({
      where: { id: payment.bookingId as string },
      include: { court: true, member: true },
    });
    if (!booking.member.userId) return;
    await this.notifier.send({
      clubId: booking.clubId,
      userId: booking.member.userId,
      type: accepted ? 'BOOKING' : 'PAYMENT',
      title: accepted ? 'Booking confirmed' : 'Your payment is on its way back',
      body: await this.label(booking),
      deepLink: `/bookings/${booking.id}`,
    });
  }

  /** `reason` is given when the club cancels, and then the deposit always goes back. */
  private async cancelRow(booking: Details, reason?: string) {
    const paid = depositOf(booking);
    const refund = paid && (!!reason || this.refundable(booking) > 0);
    const cancelled = await this.prisma.unscoped.$transaction(async (tx) => {
      // The status is part of the condition, so a payment that lands now is not lost.
      const { count } = await tx.booking.updateMany({
        where: { id: booking.id, status: booking.status },
        data: { status: 'CANCELLED', cancelledAt: this.clock.now(), holdExpiresAt: null },
      });
      if (count === 0) return false;
      await tx.bookingSlot.deleteMany({ where: { bookingId: booking.id } });
      if (refund)
        await this.payments.addRefund(
          tx,
          paid,
          reason ? 'Cancelled by the club' : 'Cancelled by the member',
        );
      return true;
    });
    if (!cancelled) {
      throw new AppError('CONFLICT', 'This booking has just changed. Please look again.');
    }
    if (refund) await this.payments.refundDue(paid.id);
    if (booking.status !== 'CONFIRMED') return;
    const body = await this.label(booking);
    const people = [booking.member, ...booking.players.map((player) => player.member)];
    for (const { id, userId } of people) {
      if (!userId) continue;
      await this.notifier.send({
        clubId: booking.clubId,
        userId,
        type: 'BOOKING',
        title: reason ? 'The club cancelled your booking' : 'Booking cancelled',
        body: reason ? `${body}. ${reason}` : body,
        deepLink: id === booking.memberId ? `/bookings/${booking.id}` : '/book',
      });
    }
  }

  private addPayment(
    tx: Tx,
    booking: {
      id: string;
      clubId: string;
      memberId: string;
      depositPiastres: number;
      court: { sport: string };
    },
    method: 'CARD' | 'WALLET',
    idempotencyKey: string,
  ) {
    return tx.payment.create({
      data: {
        clubId: booking.clubId,
        memberId: booking.memberId,
        bookingId: booking.id,
        purpose: 'BOOKING',
        description: `${booking.court.sport} court booking`,
        amountPiastres: booking.depositPiastres,
        method,
        provider: this.payments.provider.name,
        idempotencyKey,
      },
    });
  }

  private async open(actor: Actor, payment: Payment) {
    await this.payments.open(payment, await this.context.customer(actor));
  }

  /** The hours each day is open, without the ones that have passed. */
  private openHours(opening: CourtOpeningHour[], timezone: string) {
    const now = this.clock.now().getTime();
    const today = todayIn(timezone, new Date(now));
    return Array.from({ length: bookingDays }, (_value, index) => {
      const day = addDays(today, index);
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      const { opensHour, closesHour } = opening.find((row) => row.weekday === weekday) ?? {
        opensHour: 0,
        closesHour: 0,
      };
      const hours = Array.from({ length: closesHour - opensHour }, (_hour, offset) =>
        zonedToUtc(day, `${String(opensHour + offset).padStart(2, '0')}:00`, timezone),
      );
      return {
        day,
        hours: hours.filter((at) => at.getTime() > now).map((at) => at.toISOString()),
      };
    });
  }

  private async findCourt(db: Awaited<ReturnType<MemberContext['load']>>['db'], id: string) {
    const court = await db.court.findFirst({
      where: { id, isActive: true, deletedAt: null },
      include: { courtOpeningHours: true },
    });
    if (!court) throw new AppError('NOT_FOUND', 'This court is not available.');
    return court;
  }

  private async court(row: CourtRow): Promise<Court> {
    return {
      id: row.id,
      name: row.name,
      sport: row.sport,
      surface: row.surface,
      imageId: row.imageId,
      players: row.players,
      pricePiastres: row.pricePiastres,
      depositPiastres: row.depositPiastres,
    };
  }

  private canCancel(booking: { status: string; startsAt: Date }) {
    return (
      ['PENDING_PAYMENT', 'CONFIRMED'].includes(booking.status) &&
      booking.startsAt > this.clock.now()
    );
  }

  private refundable(booking: Details): number {
    const paid = depositOf(booking);
    if (!paid?.paidAt || !this.canCancel(booking)) return 0;
    const times = { paidAt: paid.paidAt, startsAt: booking.startsAt, now: this.clock.now() };
    return depositRefundable(times) ? paid.amountPiastres : 0;
  }

  private async view(booking: Details): Promise<Booking> {
    const payment =
      depositOf(booking) ??
      booking.payments.find(({ status }) => status === 'SUCCEEDED') ??
      booking.payments[0];
    const refund = booking.payments.flatMap(({ refunds }) => refunds)[0];
    return {
      id: booking.id,
      now: this.clock.now().toISOString(),
      status: booking.status,
      court: await this.court(booking.court),
      hours: hoursOf(booking),
      pricePiastres: booking.pricePiastres,
      depositPiastres: booking.depositPiastres,
      bookedBy: { fullName: booking.member.fullName, memberNo: booking.member.membershipNo },
      openSpots: booking.openSpots,
      joined: booking.players.map((player) => player.member.fullName),
      payment: payment ? attemptView(payment, booking.status === 'PENDING_PAYMENT') : null,
      canCancel: this.canCancel(booking),
      refundPiastres: this.refundable(booking),
      refund: refund ? { amountPiastres: refund.amountPiastres, status: refund.status } : null,
    };
  }

  /** "Padel Court 1, Sat 5 Dec" */
  private async label(booking: { clubId: string; startsAt: Date; court: { name: string } }) {
    const { timezone } = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: booking.clubId },
    });
    const parts = new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: timezone,
    }).formatToParts(booking.startsAt);
    const of = (type: string) => parts.find((part) => part.type === type)?.value;
    return `${booking.court.name}, ${of('weekday')} ${of('day')} ${of('month')}`;
  }
}

/** The club closed the court for work during one of these hours. */
async function isClosed(tx: Tx, clubId: string, courtId: string, hours: string[]) {
  return !!(await tx.maintenanceWindow.findFirst({
    where: {
      clubId,
      courtId,
      cancelledAt: null,
      OR: hours.map((hour) => ({
        startsAt: { lt: new Date(Date.parse(hour) + HOUR) },
        endsAt: { gt: new Date(hour) },
      })),
    },
  }));
}

const notFound = () => new AppError('NOT_FOUND', 'This booking does not exist.');
