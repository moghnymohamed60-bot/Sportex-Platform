import type { Role } from '@/shared';

/** The logged-in person. `clubId` comes from the database, never from the request. */
export interface Actor {
  userId: string;
  clubId: string;
  role: Role;
}
