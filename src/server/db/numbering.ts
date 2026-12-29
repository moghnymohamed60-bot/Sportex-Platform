import type { Prisma } from '../../generated/mysql/client';

/** One booking or request at a time in a club, so that numbers and seats are not given twice. */
export async function lockClub(tx: Prisma.TransactionClient, clubId: string) {
  await tx.$queryRaw`SELECT id FROM clubs WHERE id = ${clubId} FOR UPDATE`;
}

/** The number after `last`, such as VIS-2612-0002 after VIS-2612-0001. */
export function nextReference(prefix: string, last: string | null | undefined): string {
  return `${prefix}${String(Number(last?.slice(prefix.length) ?? 0) + 1).padStart(4, '0')}`;
}
