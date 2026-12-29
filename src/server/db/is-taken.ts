import { Prisma } from '../../generated/mysql/client';

/** Two people asked for the same hour, or for overlapping hours, at the same moment. */
export const isTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  (error.code === 'P2002' || error.code === 'P2034');
