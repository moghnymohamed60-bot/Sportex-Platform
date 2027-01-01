/**
 * How the club's revenue is counted. Money that arrives is not revenue yet: it is earned when the
 * club delivers what was paid for (IFRS 15, and Egyptian accounting standard 48). Until then the
 * club owes it to the member, as unearned revenue.
 */
export type Delivery =
  /** At one moment, such as the end of a game on a court. */
  | { kind: 'AT'; at: Date }
  /** Evenly from the first moment to the last, such as a membership. */
  | { kind: 'SPREAD'; from: Date; until: Date };

export interface Entry {
  paidAt: Date;
  piastres: number;
  refunds: { at: Date; piastres: number }[];
  delivery: Delivery;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** What came in before a moment. */
export const grossBy = (entry: Entry, moment: Date) => (entry.paidAt < moment ? entry.piastres : 0);
export const refundsBy = (entry: Entry, moment: Date) =>
  sum(entry.refunds.filter(({ at }) => at < moment).map(({ piastres }) => piastres));

function shareBy(delivery: Delivery, moment: Date) {
  if (delivery.kind === 'AT') return delivery.at < moment ? 1 : 0;
  const { from, until } = delivery;
  if (moment >= until) return 1;
  return Math.max(0, (+moment - +from) / (+until - +from));
}

/**
 * What was earned before a moment. Nothing is earned before it is paid, because the website only
 * promises something once the money is there. A refund takes its part back.
 */
export const earnedBy = (entry: Entry, moment: Date) =>
  entry.paidAt < moment
    ? Math.round((entry.piastres - refundsBy(entry, moment)) * shareBy(entry.delivery, moment))
    : 0;

export interface Moments {
  from: Date;
  /** The first moment after the span. */
  until: Date;
}
const during =
  (count: (entry: Entry, moment: Date) => number) =>
  (entries: Entry[], { from, until }: Moments) =>
    sum(entries.map((entry) => count(entry, until) - count(entry, from)));

export const earnedIn = during(earnedBy);
export const grossIn = during(grossBy);
export const refundsIn = during(refundsBy);

/** What is paid and not delivered, at a moment. */
export const heldAt = (entries: Entry[], moment: Date) =>
  sum(
    entries.map(
      (entry) => grossBy(entry, moment) - refundsBy(entry, moment) - earnedBy(entry, moment),
    ),
  );

/** Splits an amount in proportion to weights, so that the parts are the whole to the piastre. */
export function splitBy(piastres: number, weights: number[]): number[] {
  const all = sum(weights);
  let done = 0;
  let before = 0;
  return weights.map((weight, index) => {
    done += all ? weight : 1;
    const until = Math.round((piastres * done) / (all || weights.length));
    const part = index === weights.length - 1 ? piastres - before : until - before;
    before += part;
    return part;
  });
}
