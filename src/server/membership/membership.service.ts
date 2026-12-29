import {
  nextPeriod,
  todayIn,
  type CreateRenewalInput,
  type MembershipOverview,
  type PayRenewalInput,
  type Renewal,
  type RenewalMethod,
  type RenewalOptions,
} from '@/shared';
import type { Actor } from '../auth/actor';
import { AppError } from '../errors';
import { Clock } from '../clock';
import type { Payment, Prisma } from '../generated/db/client';
import { isoDay, MemberContext } from '../member/member-context';
import { NotifierService } from '../notifications/notifier.service';
import { attemptView, type PaidHandler, PaymentsService } from '../payments/payments.service';
import { isTaken } from '../db/is-taken';
import { Database } from '../db/database';
import { canSwitch, switchRequestView } from './switch-rules';

type Tx = Prisma.TransactionClient;

const details = {
  member: true,
  memberships: { include: { member: true, plan: true }, orderBy: { id: 'asc' } },
  payments: { orderBy: { id: 'desc' }, include: { refunds: true } },
} as const satisfies Prisma.RenewalInclude;

export class MembershipService implements PaidHandler, OnModuleInit {
  constructor(
    private readonly prisma: Database,
    private readonly context: MemberContext,
    private readonly payments: PaymentsService,
    private readonly notifier: NotifierService,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    this.payments.handle('RENEWAL', this);
  }

  async overview(actor: Actor): Promise<MembershipOverview> {
    const { db, club, member, people } = await this.context.circle(actor);
    const today = todayIn(club.timezone, this.clock.now());
    const [periods, plans, lastPayment, owed, request] = await Promise.all([
      db.membership.findMany({
        where: { memberId: member.id, status: 'ACTIVE' },
        orderBy: { startsOn: 'asc' },
      }),
      db.membershipPlan.findMany({
        where: { memberType: member.type, isActive: true, months: 12 },
        orderBy: { pricePiastres: 'asc' },
        take: 1,
      }),
      db.payment.findFirst({
        where: {
          memberId: member.id,
          purpose: 'RENEWAL',
          status: 'SUCCEEDED',
          refunds: { none: {} },
        },
        orderBy: { paidAt: 'desc' },
      }),
      db.payment.findFirst({
        where: {
          memberId: member.id,
          purpose: 'RENEWAL',
          method: 'AT_CLUB',
          status: 'PENDING',
          renewal: { completedAt: null },
        },
        orderBy: { id: 'desc' },
      }),
      db.membershipSwitchRequest.findFirst({
        where: { memberId: member.id },
        include: { documents: true },
        orderBy: { id: 'desc' },
      }),
    ]);
    const now = new Date(today);
    const begun = periods.filter(({ startsOn }) => startsOn <= now);
    const current = begun.at(-1);
    const next = periods.findLast(({ startsOn }) => startsOn > now);
    const family = people.slice(1).map((person) => person.member);
    const main = member.type === 'AFFILIATE' && family.find(({ type }) => type === 'MAIN');
    return {
      today,
      fullName: member.fullName,
      memberNo: member.membershipNo,
      type: member.type,
      birthDate: isoDay(member.birthDate),
      memberSince: isoDay(member.memberSince),
      period: current
        ? { startsOn: isoDay(current.startsOn), endsOn: isoDay(current.endsOn) }
        : null,
      renewedUntil: next ? isoDay(next.endsOn) : null,
      linkedTo: main ? { fullName: main.fullName, memberNo: main.membershipNo } : null,
      family: family.map(({ fullName }) => fullName),
      annualFeePiastres: plans[0]?.pricePiastres ?? null,
      lastPayment: lastPayment && {
        paidAt: (lastPayment.paidAt as Date).toISOString(),
        amountPiastres: lastPayment.amountPiastres,
      },
      owed: owed && {
        renewalId: owed.renewalId as string,
        amountPiastres: owed.amountPiastres,
      },
      canSwitch: canSwitch(member, today),
      switchRequest: request && switchRequestView(request),
    };
  }

  async options(actor: Actor): Promise<RenewalOptions> {
    const { db, club, people } = await this.context.circle(actor);
    const today = todayIn(club.timezone, this.clock.now());
    const [plans, periods] = await Promise.all([
      db.membershipPlan.findMany({
        where: { isActive: true },
        orderBy: [{ months: 'desc' }, { id: 'asc' }],
      }),
      db.membership.findMany({
        where: { memberId: { in: people.map(({ member }) => member.id) }, status: 'ACTIVE' },
      }),
    ]);
    return {
      people: people.map(({ member, relation }) => {
        const paid = paidPeriod(
          periods.filter(({ memberId }) => memberId === member.id),
          today,
        );
        return {
          memberId: member.id,
          fullName: member.fullName,
          memberNo: member.membershipNo,
          type: member.type,
          relation,
          renewedUntil: paid.ahead ? paid.until : null,
          plans: plans
            .filter(({ memberType }) => memberType === member.type)
            .map(({ id, name, months, pricePiastres }) => ({
              id,
              name,
              months,
              pricePiastres,
              period: nextPeriod(today, paid.until, months),
            })),
        };
      }),
    };
  }

  /** Saves the order and opens a payment. The new periods count once the payment succeeds. */
  async create(actor: Actor, input: CreateRenewalInput, key: string): Promise<Renewal> {
    const { db, member } = await this.context.load(actor);
    const idempotencyKey = `${member.id}:${key}`;
    const repeated = await db.payment.findFirst({ where: { idempotencyKey } });
    if (repeated?.renewalId) return this.get(actor, repeated.renewalId);

    const { people } = await this.options(actor);
    const items = input.items.map(({ memberId, planId }) => {
      const person = people.find((one) => one.memberId === memberId);
      if (!person) throw new AppError('NOT_FOUND', 'This person is not in your family.');
      if (person.renewedUntil) {
        throw new AppError('CONFLICT', `${person.fullName} is already renewed.`);
      }
      const plan = person.plans.find(({ id }) => id === planId);
      if (!plan) throw new AppError('NOT_FOUND', 'This plan is not available.');
      return { memberId, plan };
    });
    const { clubId } = actor;
    let payment: Payment;
    try {
      payment = await this.prisma.unscoped.$transaction(async (tx) => {
        const renewal = await tx.renewal.create({
          data: {
            clubId,
            memberId: member.id,
            amountPiastres: items.reduce((sum, { plan }) => sum + plan.pricePiastres, 0),
          },
        });
        await tx.membership.createMany({
          data: items.map(({ memberId, plan }) => ({
            clubId,
            memberId,
            planId: plan.id,
            renewalId: renewal.id,
            startsOn: new Date(plan.period.startsOn),
            endsOn: new Date(plan.period.endsOn),
            status: 'PENDING_PAYMENT' as const,
          })),
        });
        return this.addPayment(tx, renewal, input.method, idempotencyKey);
      });
    } catch (error) {
      if (!isTaken(error)) throw error;
      const same = await db.payment.findFirst({ where: { idempotencyKey } });
      if (!same?.renewalId) throw error;
      return this.get(actor, same.renewalId);
    }
    return this.start(actor, payment, input.returnTo);
  }

  /** Another try to pay, or another way to pay. */
  async pay(actor: Actor, id: string, input: PayRenewalInput, key: string): Promise<Renewal> {
    const { db, member } = await this.context.load(actor);
    const renewal = await db.renewal.findFirst({ where: { id, memberId: member.id } });
    if (!renewal) throw notFound();
    const idempotencyKey = `${member.id}:${key}`;
    const repeated = await db.payment.findFirst({ where: { idempotencyKey, renewalId: id } });
    if (repeated || renewal.completedAt) return this.get(actor, id);
    const payment = await this.prisma.unscoped.$transaction((tx) =>
      this.addPayment(tx, renewal, input.method, idempotencyKey),
    );
    return this.start(actor, payment, input.returnTo);
  }

  async get(actor: Actor, id: string): Promise<Renewal> {
    const { db, member } = await this.context.load(actor);
    const renewal = await db.renewal.findFirst({
      where: { id, memberId: member.id },
      include: details,
    });
    if (!renewal) throw notFound();
    const payment =
      renewal.payments.find(({ status, refunds }) => status === 'SUCCEEDED' && !refunds.length) ??
      renewal.payments[0];
    return {
      id,
      completed: renewal.completedAt !== null,
      paidBy: renewal.member.fullName,
      people: renewal.memberships.map((row) => ({
        memberId: row.memberId,
        fullName: row.member.fullName,
        memberNo: row.member.membershipNo,
        plan: row.plan.name,
        pricePiastres: row.plan.pricePiastres,
        startsOn: isoDay(row.startsOn),
        endsOn: isoDay(row.endsOn),
      })),
      amountPiastres: renewal.amountPiastres,
      payment: payment ? attemptView(payment, !renewal.completedAt) : null,
    };
  }

  /** The club's desk took the money. */
  async receivedAtClub(actor: Actor, id: string): Promise<void> {
    const db = this.prisma.forClub(actor.clubId);
    const payment = await db.payment.findFirst({
      where: { renewalId: id, method: 'AT_CLUB', status: 'PENDING' },
      orderBy: { id: 'desc' },
    });
    if (!payment) throw new AppError('NOT_FOUND', 'No payment is waiting for this renewal.');
    if (!(await this.payments.received(payment))) {
      throw new AppError('CONFLICT', 'Somebody in this renewal is already renewed.');
    }
    await db.auditLog.create({
      data: {
        clubId: actor.clubId,
        actorId: actor.userId,
        action: 'DESK_PAYMENT_RECORDED',
        entity: 'payment',
        entityId: payment.id,
      },
    });
  }

  async paid(tx: Tx, payment: Payment): Promise<boolean> {
    const renewalId = payment.renewalId as string;
    // Locking reads see the newest rows and make two renewals of one person wait for each other.
    await tx.$queryRaw`
      SELECT m.id FROM members m JOIN memberships s ON s.member_id = m.id
      WHERE s.renewal_id = ${renewalId} ORDER BY m.id FOR UPDATE`;
    const renewal = await tx.renewal.findUniqueOrThrow({
      where: { id: renewalId },
      include: { club: true, memberships: { include: { plan: true } } },
    });
    if (renewal.completedAt) return false;
    const today = todayIn(renewal.club.timezone, this.clock.now());
    const orders = [];
    for (const membership of renewal.memberships) {
      const periods = await tx.$queryRaw<{ startsOn: Date; endsOn: Date }[]>`
        SELECT starts_on AS startsOn, ends_on AS endsOn FROM memberships
        WHERE member_id = ${membership.memberId} AND status = 'ACTIVE' FOR UPDATE`;
      const { until, ahead } = paidPeriod(periods, today);
      // Somebody else paid for this person first.
      if (ahead) return false;
      orders.push({ id: membership.id, ...nextPeriod(today, until, membership.plan.months) });
    }
    for (const { id, startsOn, endsOn } of orders) {
      await tx.membership.update({
        where: { id },
        data: { startsOn: new Date(startsOn), endsOn: new Date(endsOn), status: 'ACTIVE' },
      });
    }
    await tx.renewal.update({
      where: { id: renewalId },
      data: { completedAt: this.clock.now() },
    });
    return true;
  }

  async afterPaid(payment: Payment, accepted: boolean): Promise<void> {
    const renewal = await this.prisma.unscoped.renewal.findUniqueOrThrow({
      where: { id: payment.renewalId as string },
      include: details,
    });
    const { clubId } = renewal;
    const names = renewal.memberships.map((row) => row.member.fullName).join(', ');
    if (renewal.member.userId) {
      await this.notifier.send({
        clubId,
        userId: renewal.member.userId,
        type: accepted ? 'MEMBERSHIP' : 'PAYMENT',
        title: accepted ? 'Membership renewed' : 'Your payment is on its way back',
        body: accepted ? names : `${names}: this renewal was already paid`,
        deepLink: '/membership',
      });
    }
    if (!accepted) return;
    for (const { member } of renewal.memberships) {
      if (!member.userId || member.id === renewal.memberId) continue;
      await this.notifier.send({
        clubId,
        userId: member.userId,
        type: 'MEMBERSHIP',
        title: 'Membership renewed',
        body: `${renewal.member.fullName} renewed your membership`,
        deepLink: '/membership',
      });
    }
  }

  private async addPayment(
    tx: Tx,
    renewal: { id: string; clubId: string; memberId: string; amountPiastres: number },
    method: RenewalMethod,
    idempotencyKey: string,
  ) {
    const { clubId, memberId } = renewal;
    // A new choice replaces what was still to be paid at the desk.
    await tx.payment.updateMany({
      where: { clubId, memberId, purpose: 'RENEWAL', method: 'AT_CLUB', status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
    return tx.payment.create({
      data: {
        clubId,
        memberId,
        renewalId: renewal.id,
        purpose: 'RENEWAL',
        description: 'Membership renewal',
        amountPiastres: renewal.amountPiastres,
        method,
        provider: method === 'AT_CLUB' ? 'club' : this.payments.provider.name,
        idempotencyKey,
      },
    });
  }

  private async start(actor: Actor, payment: Payment, returnTo: 'app' | 'web') {
    if (payment.method !== 'AT_CLUB') {
      await this.payments.open(payment, await this.context.customer(actor), returnTo);
    }
    return this.get(actor, payment.renewalId as string);
  }
}

const notFound = () => new AppError('NOT_FOUND', 'This renewal does not exist.');

/** Until when somebody has paid, and whether that includes a period that has not begun. */
function paidPeriod(periods: { startsOn: Date; endsOn: Date }[], today: string) {
  const last = periods.reduce<Date | null>(
    (end, { endsOn }) => (!end || endsOn > end ? endsOn : end),
    null,
  );
  return {
    until: last && isoDay(last),
    ahead: periods.some(({ startsOn }) => isoDay(startsOn) > today),
  };
}
