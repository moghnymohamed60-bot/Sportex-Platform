import type { PrismaClient } from '../../generated/mysql/client';
import { forClub } from './for-club';

export class Database {
  constructor(
    /** Not limited to a club. Only for login, sessions and jobs that work across clubs. */
    readonly unscoped: PrismaClient,
  ) {}

  /** What every feature uses. It sees and writes one club's rows only. */
  forClub(clubId: string) {
    return forClub(this.unscoped, clubId);
  }
}
