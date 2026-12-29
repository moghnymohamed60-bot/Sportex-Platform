import { inject } from 'vitest';
import { copy } from '../../scripts/db.ts';

/** Files can run at the same time and in any order without seeing each other's rows. */
const id = `${process.env.VITEST_POOL_ID}_${Date.now()}`;
process.env.DATABASE_URL = await copy(inject('databaseUrl'), id);
