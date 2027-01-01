import 'server-only';
import { idOf, one } from '@/lib/page';
import { operationsQuerySchema, periodQuerySchema, type OperationsQuery } from '@/shared';
import { services } from './app';
import type { Actor } from './auth/actor';
import { orNotFound } from './page';

type Search = Record<string, string | string[] | undefined>;

/** The month, quarter or year in the address. What makes no sense counts as absent. */
export const periodIn = (search: Search) => ({
  by: periodQuerySchema.shape.by.safeParse(one(search.by)).data,
  at: periodQuerySchema.shape.at.safeParse(one(search.at)).data,
});

/** The figures of the activity report, for its page and for its files. */
export async function activityFor(actor: Actor, search: Search) {
  const day = (value: Search[string]) =>
    operationsQuerySchema.shape.from.safeParse(one(value)).data;
  const query: OperationsQuery = {
    ...periodIn(search),
    from: day(search.from),
    to: day(search.to),
    sport: idOf(search.sport),
  };
  return { query, page: await orNotFound(services().reports.operations(actor, query)) };
}
