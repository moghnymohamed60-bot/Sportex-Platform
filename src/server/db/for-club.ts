import type { PrismaClient } from '../../generated/mysql/client.ts';

/** Tables without club_id. They are reached through the user, never through a club client. */
const NOT_CLUB_OWNED = new Set(['Club', 'WebSession', 'PasswordReset']);

type Args = { where?: object; data?: object | object[]; create?: object };

/**
 * A client that can only see and write one club's rows. Feature modules must use this
 * and not the raw client.
 *
 * It scopes the top-level model of each query. Prisma does not pass nested reads and
 * writes through extensions, so take a related id from the request only after loading
 * that row with this client.
 */
export function forClub(prisma: PrismaClient, clubId: string) {
  return prisma.$extends({
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (NOT_CLUB_OWNED.has(model)) {
            throw new Error(`${model} is not owned by a club; use the unscoped client`);
          }
          const scoped = { ...(args as Args) };
          const own = (row: object) => ({ ...row, clubId });

          if (operation === 'create' || operation.startsWith('createMany')) {
            scoped.data = Array.isArray(scoped.data)
              ? scoped.data.map(own)
              : own(scoped.data ?? {});
          } else {
            scoped.where = { ...scoped.where, clubId };
            if (operation === 'upsert') scoped.create = own(scoped.create ?? {});
            // A row can never be moved to another club.
            if (operation.startsWith('update') && scoped.data) scoped.data = own(scoped.data);
          }
          return query(scoped as typeof args);
        },
      },
    },
  });
}

export type ClubClient = ReturnType<typeof forClub>;
