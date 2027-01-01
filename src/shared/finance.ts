import { z } from 'zod';
import { periodKinds } from './period';

const day = z.iso.date();
const span = z.object({ from: day, to: day });
/** In piastres. */
const money = z.number().int();

export const streams = ['FACILITIES', 'SPORTS', 'MEMBERSHIPS', 'TRIPS', 'VISITORS'] as const;
export const moneyFigures = z.object({
  /** Revenue for what the club has delivered. */
  earned: money,
  previous: money,
  lastYear: money,
  year: money,
  /** Money that arrived and that went back, by the day it moved. */
  gross: money,
  refunds: money,
  payments: z.number(),
});
const heldSchema = z.object({
  /** Paid, but not delivered yet, before the period. */
  opening: money,
  received: money,
  earned: money,
  closing: money,
});
export const financeSchema = z.object({
  club: z.string(),
  today: day,
  period: span.extend({ by: z.enum(periodKinds), at: z.string() }),
  /** True while the period still runs. Its figures end today. */
  running: z.boolean(),
  until: day,
  compared: z.object({ previous: span, lastYear: span, year: span }),
  total: moneyFigures,
  streams: z.array(
    z.object({
      stream: z.enum(streams),
      total: moneyFigures,
      lines: z.array(z.object({ name: z.string(), figures: moneyFigures })),
      held: heldSchema,
    }),
  ),
  held: heldSchema,
  methods: z.array(
    z.object({
      method: z.enum(['CARD', 'WALLET', 'AT_CLUB']),
      payments: z.number(),
      gross: money,
      refunds: money,
    }),
  ),
  /** The twelve months up to the end of the period. */
  trend: z.array(z.object({ month: z.string(), earned: money, net: money })),
  /** As it is now, not at the end of the period. */
  open: z.object({
    atClub: z.object({ count: z.number(), piastres: money }),
    refunds: z.object({ count: z.number(), piastres: money }),
  }),
  /** The rest of the court price of games in the period. The website only takes the deposit. */
  courtBalance: z.object({ count: z.number(), piastres: money }),
});
/** One movement of money, for the accountant's file. */
export interface LedgerRow {
  at: string;
  kind: 'PAYMENT' | 'REFUND';
  id: string;
  membershipNo: string;
  stream: Stream;
  line: string;
  method: Finance['methods'][number]['method'];
  reference: string;
  /** Below zero for a refund. */
  piastres: number;
}

export type Stream = (typeof streams)[number];
export type MoneyFigures = z.infer<typeof moneyFigures>;
export type Finance = z.infer<typeof financeSchema>;

/** The lines of the revenue statement. A trip that is paid but still to come has none yet. */
export const earningLines = ({ stream, lines }: Finance['streams'][number]) =>
  stream === 'TRIPS'
    ? lines.filter(
        ({ figures }) => figures.earned || figures.previous || figures.lastYear || figures.year,
      )
    : lines;

/** How much bigger than before, 0.25 for a quarter more. Nothing can be compared with zero. */
export const growth = (now: number, before: number) =>
  before ? (now - before) / Math.abs(before) : null;
