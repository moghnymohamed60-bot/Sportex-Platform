import {
  addDays,
  holdMinutes,
  paymentPurposes,
  todayIn,
  zonedToUtc,
  type PageQuery,
  type PaymentAttempt,
  type PaymentPage,
  type PaymentSummary,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import type { Config } from '../config';
import type { Payment, PaymentPurpose, Prisma } from '../../generated/mysql/client';
import { MemberContext } from '../member/member-context';
import { isTaken } from '../db/is-taken';
import { Database } from '../db/database';
import { MockPaymentProvider } from './mock.provider';
import { PaymentProvider, type PaymentRequest, type PaymentResult } from './payment-provider';
import { createLogger } from '../logger';

type Tx = Prisma.TransactionClient;

/** What a feature does when one of its payments has succeeded. */
export interface PaidHandler {
  /** `false` means that the money can't be used any more and goes back. */
  paid(tx: Tx, payment: Payment): Promise<boolean>;
  /** Runs after the change is saved, for messages. */
  afterPaid?(payment: Payment, accepted: boolean): Promise<void>;
}

/** Where the browser goes after the payment page, and what it needs to know there. */
export const returnQuery = (payment: Payment): Record<string, string> =>
  payment.renewalId
    ? { renewal: payment.renewalId }
    : payment.tripBookingId
      ? { trip: payment.tripBookingId }
      : { booking: payment.bookingId ?? '' };

/** `waiting` means that what it pays for is not paid yet, so the payment page is still useful. */
export const attemptView = (payment: Payment, waiting: boolean): PaymentAttempt => ({
  status: payment.status,
  method: payment.method,
  failure: !payment.failureCode
    ? null
    : payment.failureCode === 'CARD_INVALID'
      ? 'CARD_INVALID'
      : 'PAYMENT_FAILED',
  checkoutUrl: waiting && payment.status === 'PENDING' ? payment.checkoutUrl : null,
});

const MONTHS = 4;
const MINUTE = 60_000;
/** Long enough that two attempts for one refund never overlap. */
const REFUND_RETRY = 5 * MINUTE;

class Unusable extends Error {}

export class PaymentsService {
  private readonly logger = createLogger(PaymentsService.name);
  private readonly handlers = new Map<PaymentPurpose, PaidHandler>();

  constructor(
    private readonly config: Config,
    private readonly prisma: Database,
    readonly provider: PaymentProvider,
    private readonly context: MemberContext,
    private readonly clock: Clock,
  ) {}

  handle(purpose: PaymentPurpose, handler: PaidHandler) {
    this.handlers.set(purpose, handler);
  }

  /** Opens the provider's page. The payment row must be saved already. */
  async open(payment: Payment, customer: PaymentRequest['customer']): Promise<void> {
    const api = `${this.config.APP_URL}/api/v1/payments`;
    const query = new URLSearchParams(returnQuery(payment));
    try {
      const { checkoutUrl, order } = await this.provider.start({
        reference: payment.id,
        amountPiastres: payment.amountPiastres,
        method: payment.method === 'WALLET' ? 'WALLET' : 'CARD',
        description: payment.description,
        customer,
        expiresInSeconds: holdMinutes * 60,
        webhookUrl: `${api}/webhook/${this.provider.name}`,
        returnUrl: `${api}/return?${query}`,
      });
      await this.prisma.unscoped.payment.update({
        where: { id: payment.id },
        data: { checkoutUrl, providerOrder: order },
      });
    } catch (error) {
      this.logger.error('The payment page did not open', (error as Error).stack);
      await this.prisma.unscoped.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', failureCode: 'PAYMENT_FAILED' },
      });
    }
  }

  /** The payment behind a link to the demo page, or null when the link is wrong. */
  async demo(id: string, key: string): Promise<Payment | null> {
    const { provider } = this;
    if (!(provider instanceof MockPaymentProvider) || !provider.matches(id, key)) return null;
    return this.prisma.unscoped.payment.findFirst({ where: { id, provider: provider.name } });
  }

  returnPath(payment: Payment): string {
    return `/api/v1/payments/return?${new URLSearchParams(returnQuery(payment))}`;
  }

  /** Saves a signed result. The same result can arrive more than once and in any order. */
  async settle(result: PaymentResult): Promise<void> {
    const payment = await this.prisma.unscoped.payment.findUnique({
      where: { id: result.reference },
    });
    const genuine =
      payment &&
      payment.provider === this.provider.name &&
      payment.providerOrder === result.order &&
      payment.amountPiastres === result.amountPiastres &&
      payment.currency === result.currency;
    if (!genuine) {
      this.logger.error(`A payment result does not match any payment: ${result.reference}`);
      return;
    }
    if (!result.success) {
      // One payment page allows several tries, so a failure never undoes a success.
      await this.prisma.unscoped.payment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: { status: 'FAILED', failureCode: result.failure ?? 'PAYMENT_FAILED' },
      });
      return;
    }
    if ((await this.confirm(payment, result.providerRef)) === false) {
      await this.refundDue(payment.id);
    }
  }

  /** Records money that was paid at the club's desk. `false` means that it can't be used. */
  async received(payment: Payment): Promise<boolean> {
    if (payment.method !== 'AT_CLUB') throw new Error('Only desk payments are recorded by hand');
    return (await this.confirm(payment, null)) !== false;
  }

  /** Null when the payment had been confirmed before. */
  private async confirm(payment: Payment, providerRef: string | null): Promise<boolean | null> {
    const atDesk = payment.method === 'AT_CLUB';
    const handler = this.handlers.get(payment.purpose);
    if (!handler) throw new Error(`Nothing handles ${payment.purpose} payments`);
    const save = () =>
      this.prisma.unscoped.$transaction(async (tx) => {
        const { count } = await tx.payment.updateMany({
          where: { id: payment.id, status: { not: 'SUCCEEDED' } },
          data: {
            status: 'SUCCEEDED',
            failureCode: null,
            providerRef,
            paidAt: this.clock.now(),
          },
        });
        if (count === 0) return null;
        const used = await handler.paid(tx, payment);
        if (!used) {
          // At the desk nothing is taken. The rollback leaves the payment open.
          if (atDesk) throw new Unusable();
          await this.addRefund(tx, payment, 'Paid too late');
        }
        return used;
      });
    // When somebody takes the same hour at this moment, the second look sees it.
    try {
      const accepted = await save().catch((error: unknown) => {
        if (isTaken(error)) return save();
        throw error;
      });
      if (accepted !== null) await handler.afterPaid?.(payment, accepted);
      return accepted;
    } catch (error) {
      if (error instanceof Unusable) return false;
      throw error;
    }
  }

  /** Records that a payment goes back. Call `refundDue` once the transaction is saved. */
  async addRefund(tx: Tx, payment: Payment, reason: string) {
    await tx.refund.create({
      data: {
        clubId: payment.clubId,
        paymentId: payment.id,
        amountPiastres: payment.amountPiastres,
        reason,
        createdAt: this.clock.now(),
      },
    });
  }

  /** Sends refunds that the provider has not accepted yet. */
  async refundDue(paymentId?: string): Promise<void> {
    const waiting = {
      status: 'PENDING' as const,
      OR: [
        { attemptedAt: null },
        { attemptedAt: { lt: new Date(Date.now() - REFUND_RETRY + MINUTE) } },
      ],
    };
    const refunds = await this.prisma.unscoped.refund.findMany({
      where: { ...waiting, ...(paymentId && { paymentId }) },
      include: { payment: true },
      take: 100,
    });
    for (const { id, amountPiastres, payment } of refunds) {
      if (payment.provider !== this.provider.name || !payment.providerRef) continue;
      // Only one process may ask for this refund.
      const { count } = await this.prisma.unscoped.refund.updateMany({
        where: { id, ...waiting },
        data: { attemptedAt: new Date() },
      });
      if (count === 0) continue;
      try {
        const providerRef = await this.provider.refund(payment.providerRef, amountPiastres);
        await this.prisma.unscoped.refund.update({
          where: { id },
          data: { status: 'SUCCEEDED', providerRef },
        });
      } catch (error) {
        this.logger.error(`Refund ${id} was not accepted`, (error as Error).stack);
      }
    }
  }

  async list(actor: Actor, { cursor, limit }: PageQuery): Promise<PaymentPage> {
    const { db, member } = await this.context.load(actor);
    const rows = await db.payment.findMany({
      where: { memberId: member.id, status: 'SUCCEEDED' },
      include: { refunds: true },
      orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return {
      items: rows.slice(0, limit).map((row) => ({
        id: row.id,
        purpose: row.purpose,
        description: row.description,
        amountPiastres: row.amountPiastres,
        refundedPiastres: refunded(row.refunds),
        paidAt: (row.paidAt as Date).toISOString(),
        bookingId: row.bookingId,
        tripBookingId: row.tripBookingId,
      })),
      next: rows.length > limit ? (rows[limit - 1]?.id ?? null) : null,
    };
  }

  async summary(actor: Actor): Promise<PaymentSummary> {
    const now = this.clock.now();
    const { db, club, member } = await this.context.load(actor);
    const months: string[] = [];
    for (let day = todayIn(club.timezone, now); months.length < MONTHS;) {
      months.unshift(day.slice(0, 7));
      day = addDays(`${day.slice(0, 7)}-01`, -1);
    }
    const [rows, bookings] = await Promise.all([
      db.payment.findMany({
        where: {
          memberId: member.id,
          status: 'SUCCEEDED',
          paidAt: { gte: zonedToUtc(`${months[0]}-01`, '00:00', club.timezone) },
        },
        include: { refunds: true },
      }),
      db.booking.findMany({
        where: { memberId: member.id, status: 'CONFIRMED', endsAt: { gt: now } },
        include: { court: true },
        orderBy: { startsAt: 'asc' },
      }),
    ]);
    const spent = rows
      .map((row) => ({
        purpose: row.purpose,
        month: todayIn(club.timezone, row.paidAt as Date).slice(0, 7),
        piastres: row.amountPiastres - refunded(row.refunds),
      }))
      .filter(({ piastres }) => piastres > 0);
    const total = (of: typeof spent) => of.reduce((sum, { piastres }) => sum + piastres, 0);
    return {
      now: now.toISOString(),
      fullName: member.fullName,
      months: months.map((month) => ({
        month,
        totalPiastres: total(spent.filter((row) => row.month === month)),
      })),
      count: spent.length,
      purposes: paymentPurposes
        .map((purpose) => ({
          purpose,
          totalPiastres: total(spent.filter((row) => row.purpose === purpose)),
        }))
        .filter(({ totalPiastres }) => totalPiastres > 0)
        .sort((a, b) => b.totalPiastres - a.totalPiastres),
      due: bookings
        .map((booking) => ({
          bookingId: booking.id,
          title: booking.court.name,
          hours: booking.hours as string[],
          amountPiastres: booking.pricePiastres - booking.depositPiastres,
        }))
        .filter(({ amountPiastres }) => amountPiastres > 0),
    };
  }
}

/** A refund that waits for the bank still counts as given back. */
const refunded = (refunds: { status: string; amountPiastres: number }[]) =>
  refunds.reduce(
    (sum, { status, amountPiastres }) => sum + (status === 'FAILED' ? 0 : amountPiastres),
    0,
  );
