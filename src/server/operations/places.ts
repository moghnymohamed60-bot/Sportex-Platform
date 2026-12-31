import type { Prisma } from '../../generated/mysql/client';

/** Why a place of the club can't be used at a time. Null when it is free. */
export async function placeTaken(
  tx: Pick<Prisma.TransactionClient, 'session' | 'maintenanceWindow'>,
  {
    clubId,
    facilityId,
    startsAt,
    endsAt,
    except = [],
  }: { clubId: string; facilityId: string; startsAt: Date; endsAt: Date; except?: string[] },
): Promise<'BOOKED' | 'MAINTENANCE' | null> {
  const during = { clubId, facilityId, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } };
  const [session, repair] = await Promise.all([
    tx.session.findFirst({ where: { ...during, deletedAt: null, id: { notIn: except } } }),
    tx.maintenanceWindow.findFirst({ where: { ...during, cancelledAt: null } }),
  ]);
  return repair ? 'MAINTENANCE' : session ? 'BOOKED' : null;
}
