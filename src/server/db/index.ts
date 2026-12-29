import 'server-only';
import { config } from '../config';
import { createPrismaClient } from './client';

type Client = ReturnType<typeof createPrismaClient>;
const store = globalThis as { sportexPrisma?: Client };

/** One connection pool for the whole process. Connects on first use, so a build needs none. */
export const prismaClient = () =>
  (store.sportexPrisma ??= createPrismaClient(config().DATABASE_URL));
