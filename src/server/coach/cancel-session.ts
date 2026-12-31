import type { Prisma } from '../../generated/mysql/client';
import { lockClub } from '../db/numbering';

/** Calls off a session, and the match that belongs to it. */
export async function cancelSession(
  tx: Prisma.TransactionClient,
  { clubId, userId, id, now }: { clubId: string; userId: string; id: string; now: Date },
) {
  await lockClub(tx, clubId);
  const { count } = await tx.session.updateMany({
    where: { id, clubId, deletedAt: null },
    data: { cancelledAt: now, deletedAt: now },
  });
  if (!count) return;
  await tx.match.updateMany({
    where: { clubId, sessionId: id, status: 'SCHEDULED' },
    data: { status: 'CANCELLED' },
  });
  await tx.auditLog.create({
    data: {
      clubId,
      actorId: userId,
      action: 'SESSION_CANCELLED',
      entity: 'session',
      entityId: id,
    },
  });
}
