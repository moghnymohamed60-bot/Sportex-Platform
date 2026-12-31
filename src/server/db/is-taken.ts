/**
 * Two people asked for the same hour, or for overlapping hours, at the same moment.
 * Reads the code only: both database clients have error classes of their own.
 */
export const isTaken = (error: unknown) =>
  error instanceof Error && ['P2002', 'P2034'].includes((error as { code?: string }).code ?? '');
