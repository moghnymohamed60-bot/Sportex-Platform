import 'server-only';
import { config } from '../config.ts';
import { createPrismaClient } from './client.ts';
import { forClub } from './for-club.ts';

type Client = ReturnType<typeof createPrismaClient>;
const store = globalThis as { sportexPrisma?: Client };

/**
 * Not limited to a club. Only for login, sessions and system jobs.
 * Connects on first use, so that a build needs no database.
 */
export const systemDb = () => (store.sportexPrisma ??= createPrismaClient(config().DATABASE_URL));

/** What every feature uses. It sees and writes one club's rows only. */
export const clubDb = (clubId: string) => forClub(systemDb(), clubId);
