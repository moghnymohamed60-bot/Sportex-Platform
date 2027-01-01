import {
  addDays,
  comparedWith,
  periodFrom,
  periodOn,
  movePeriod,
  streams,
  todayIn,
  zonedToUtc,
  type Finance,
  type LedgerRow,
  type MoneyFigures,
  type PeriodQuery,
  type Stream,
} from '@/shared';
import type { Prisma } from '../../generated/mysql/client';
import type { Actor } from '../auth/actor';
import { Clock } from '../clock';
import { Database } from '../db/database';
import type { ClubClient } from '../db/for-club';
import { isoDay } from '../member/member-context';
import {
  earnedIn,
  grossIn,
  heldAt,
  refundsIn,
  splitBy,
  type Delivery,
  type Entry,
  type Moments,
} from './finance-rules';

const STREAM: Record<Prisma.PaymentGetPayload<object>['purpose'], Stream> = {
  BOOKING: 'FACILITIES',
  GYM: 'FACILITIES',
  ACADEMY: 'SPORTS',
  RENEWAL: 'MEMBERSHIPS',
  TRIP: 'TRIPS',
  VISITOR: 'VISITORS',
};
const METHODS = ['CARD', 'WALLET', 'AT_CLUB'] as const;
const SENT = { status: { not: 'FAILED' } } as const;

const details = {
  member: { select: { membershipNo: true } },
  refunds: { where: SENT },
  booking: { include: { court: true } },
  tripBooking: { include: { trip: true } },
  renewal: { include: { memberships: { include: { plan: true }, orderBy: { id: 'asc' } } } },
} as const satisfies Prisma.PaymentInclude;
type Row = Prisma.PaymentGetPayload<{ include: typeof details }>;

interface Line extends Entry {
  stream: Stream;
  name: string;
  row: Row;
}

/** The club's revenue. It knows payments and refunds only, because the site records no costs. */
export class FinanceService {
  constructor(
    private readonly prisma: Database,
    private readonly clock: Clock,
  ) {}

  async report(actor: Actor, query: PeriodQuery): Promise<Finance> {
    const { db, club, today } = await this.load(actor);
    const period = periodFrom(query, today);
    const { running, until, ...compared } = comparedWith(period, today);
    // A game tonight is not played yet, so nothing counts beyond this moment.
    const moment = new Date(+this.clock.now() + 1);
    const moments = ({ from, to }: { from: string; to: string }): Moments => {
      const end = zonedToUtc(addDays(to, 1), '00:00', club.timezone);
      return { from: zonedToUtc(from, '00:00', club.timezone), until: end < moment ? end : moment };
    };
    const now = moments({ from: period.from, to: until });
    const spans = {
      previous: moments(compared.previous),
      lastYear: moments(compared.lastYear),
      year: moments(compared.year),
    };
    const lastMonth = periodOn('month', until);
    const months = Array.from({ length: 12 }, (_, index) => movePeriod(lastMonth, index - 11));
    const first = [spans.lastYear.from, moments(months[0] ?? period).from].reduce((a, b) =>
      a < b ? a : b,
    );
    const [entries, courts, plans, atClub, refunds, games] = await Promise.all([
      this.entries(db, club.timezone, first, now.until),
      db.court.findMany({ where: { isActive: true, deletedAt: null }, orderBy: { name: 'asc' } }),
      db.membershipPlan.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      db.payment.aggregate({
        where: { status: 'PENDING', method: 'AT_CLUB' },
        _count: true,
        _sum: { amountPiastres: true },
      }),
      db.refund.aggregate({
        where: { status: 'PENDING' },
        _count: true,
        _sum: { amountPiastres: true },
      }),
      db.booking.findMany({
        where: { status: 'CONFIRMED', endsAt: { gte: now.from, lt: now.until } },
        select: { pricePiastres: true, depositPiastres: true },
      }),
    ]);

    const figures = (rows: Line[]): MoneyFigures => ({
      earned: earnedIn(rows, now),
      previous: earnedIn(rows, spans.previous),
      lastYear: earnedIn(rows, spans.lastYear),
      year: earnedIn(rows, spans.year),
      gross: grossIn(rows, now),
      refunds: refundsIn(rows, now),
      payments: paidIn(rows, now),
    });
    const held = (rows: Line[]) => {
      const { earned, gross, refunds: back } = figures(rows);
      return {
        opening: heldAt(rows, now.from),
        received: gross - back,
        earned,
        closing: heldAt(rows, now.until),
      };
    };
    // What the club offers shows with a zero too.
    const offered: Partial<Record<Stream, string[]>> = {
      FACILITIES: courts.map(({ name }) => name),
      MEMBERSHIPS: plans.map(({ name }) => name),
    };
    const owed = games.filter(
      ({ pricePiastres, depositPiastres }) => pricePiastres > depositPiastres,
    );
    return {
      club: club.name,
      today,
      period,
      running,
      until,
      compared,
      total: figures(entries),
      streams: streams.map((stream) => {
        const rows = entries.filter((entry) => entry.stream === stream);
        const names = new Set([...(offered[stream] ?? []), ...rows.map(({ name }) => name)]);
        return {
          stream,
          total: figures(rows),
          lines: [...names]
            .map((name) => ({ name, figures: figures(rows.filter((row) => row.name === name)) }))
            .filter(
              ({ name, figures: all }) =>
                offered[stream]?.includes(name) || Object.values(all).some(Boolean),
            )
            .sort((a, b) => b.figures.earned - a.figures.earned || a.name.localeCompare(b.name)),
          held: held(rows),
        };
      }),
      held: held(entries),
      methods: METHODS.map((method) => {
        const rows = entries.filter(({ row }) => row.method === method);
        return {
          method,
          payments: paidIn(rows, now),
          gross: grossIn(rows, now),
          refunds: refundsIn(rows, now),
        };
      }),
      trend: months.map((month) => {
        const span = moments({ from: month.from, to: month.to > until ? until : month.to });
        return {
          month: month.at,
          earned: earnedIn(entries, span),
          net: grossIn(entries, span) - refundsIn(entries, span),
        };
      }),
      open: {
        atClub: { count: atClub._count, piastres: atClub._sum.amountPiastres ?? 0 },
        refunds: { count: refunds._count, piastres: refunds._sum.amountPiastres ?? 0 },
      },
      courtBalance: {
        count: owed.length,
        piastres: owed.reduce((sum, row) => sum + row.pricePiastres - row.depositPiastres, 0),
      },
    };
  }

  /** Every payment and refund of the period, oldest first. Taking it out of the site is noted. */
  async ledger(actor: Actor, query: PeriodQuery): Promise<LedgerRow[]> {
    const { db, club, today } = await this.load(actor);
    const { from, to } = periodFrom(query, today);
    const span = {
      gte: zonedToUtc(from, '00:00', club.timezone),
      lt: zonedToUtc(addDays(to < today ? to : today, 1), '00:00', club.timezone),
    };
    const rows = await db.payment.findMany({
      where: {
        status: 'SUCCEEDED',
        OR: [{ paidAt: span }, { refunds: { some: { ...SENT, createdAt: span } } }],
      },
      include: details,
    });
    const inside = (at: Date) => at >= span.gte && at < span.lt;
    await this.prisma.unscoped.auditLog.create({
      data: {
        clubId: actor.clubId,
        actorId: actor.userId,
        action: 'FINANCE_EXPORTED',
        entity: 'club',
        entityId: actor.clubId,
      },
    });
    return rows
      .flatMap((row) => {
        const same = {
          membershipNo: row.member.membershipNo,
          stream: STREAM[row.purpose],
          line: nameOf(row),
          method: row.method,
        };
        const paidAt = row.paidAt as Date;
        return [
          ...(inside(paidAt)
            ? [
                {
                  ...same,
                  at: paidAt.toISOString(),
                  kind: 'PAYMENT' as const,
                  id: row.id,
                  reference: row.providerRef ?? '',
                  piastres: row.amountPiastres,
                },
              ]
            : []),
          ...row.refunds
            .filter(({ createdAt }) => inside(createdAt))
            .map((refund) => ({
              ...same,
              at: refund.createdAt.toISOString(),
              kind: 'REFUND' as const,
              id: refund.id,
              reference: refund.providerRef ?? '',
              piastres: -refund.amountPiastres,
            })),
        ];
      })
      .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }

  /** Every payment that can still change a figure after `first`. Older ones are fully earned. */
  private async entries(
    db: ClubClient,
    timeZone: string,
    first: Date,
    until: Date,
  ): Promise<Line[]> {
    const rows = await db.payment.findMany({
      where: {
        status: 'SUCCEEDED',
        paidAt: { lt: until },
        OR: [
          { paidAt: { gte: first } },
          { refunds: { some: { createdAt: { gte: first } } } },
          { booking: { endsAt: { gte: first } } },
          { tripBooking: { trip: { endsAt: { gte: first } } } },
          {
            renewal: { memberships: { some: { endsOn: { gte: new Date(+first - 86_400_000) } } } },
          },
        ],
      },
      include: details,
    });
    return rows.flatMap((row): Line[] => {
      const paidAt = row.paidAt as Date;
      const refunds = row.refunds.map(({ createdAt, amountPiastres }) => ({
        at: createdAt,
        piastres: amountPiastres,
      }));
      const stream = STREAM[row.purpose];
      const whole = (delivery: Delivery) => [
        { stream, name: nameOf(row), row, paidAt, piastres: row.amountPiastres, refunds, delivery },
      ];
      const { booking, tripBooking, renewal } = row;
      if (booking) {
        // What the club keeps of a cancelled booking is earned on that day.
        const at = booking.status === 'CONFIRMED' ? booking.endsAt : booking.cancelledAt;
        return whole({ kind: 'AT', at: at ?? paidAt });
      }
      if (tripBooking) {
        const { status, cancelledAt, trip } = tripBooking;
        return whole({
          kind: 'AT',
          at: (status === 'CONFIRMED' ? trip.endsAt : cancelledAt) ?? paidAt,
        });
      }
      const memberships = renewal?.memberships ?? [];
      // The site does not know which days a fee for a gym, an academy or a visitor covers.
      if (!memberships.length) return whole({ kind: 'AT', at: paidAt });
      const prices = memberships.map(({ plan }) => plan.pricePiastres);
      const paid = splitBy(row.amountPiastres, prices);
      const back = refunds.map((refund) => splitBy(refund.piastres, prices));
      return memberships.map(({ plan, startsOn, endsOn }, index) => ({
        stream,
        name: plan.name,
        row,
        paidAt,
        piastres: paid[index] ?? 0,
        refunds: refunds.map(({ at }, one) => ({ at, piastres: back[one]?.[index] ?? 0 })),
        delivery: {
          kind: 'SPREAD',
          from: zonedToUtc(isoDay(startsOn), '00:00', timeZone),
          until: zonedToUtc(addDays(isoDay(endsOn), 1), '00:00', timeZone),
        },
      }));
    });
  }

  private async load(actor: Actor) {
    const club = await this.prisma.unscoped.club.findUniqueOrThrow({
      where: { id: actor.clubId },
    });
    return {
      db: this.prisma.forClub(actor.clubId),
      club,
      today: todayIn(club.timezone, this.clock.now()),
    };
  }
}

/** One renewal can be several lines, but it is one payment. */
const paidIn = (lines: Line[], { from, until }: Moments) =>
  new Set(lines.filter(({ paidAt }) => paidAt >= from && paidAt < until).map(({ row }) => row.id))
    .size;

/** What was sold: the court, the trip or the plan, and otherwise the words on the receipt. */
const nameOf = ({ booking, tripBooking, renewal, description }: Row) =>
  booking?.court.name ??
  tripBooking?.trip.title ??
  ([...new Set(renewal?.memberships.map(({ plan }) => plan.name))].join(', ') || description);
