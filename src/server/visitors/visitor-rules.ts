import type { ErrorCode, VisitStatus } from '@/shared';
import { addDays } from '@/shared';
import type { VisitorInviteStatus } from '../../generated/mysql/client';

/** A day that went by without a visit ends the invitation. */
export function visitStatus(
  invite: { status: VisitorInviteStatus; visitDay: string },
  today: string,
): VisitStatus {
  const open = invite.status === 'PENDING' || invite.status === 'APPROVED';
  return open && invite.visitDay < today ? 'EXPIRED' : invite.status;
}

/** Why the gate can't let this visitor in, or null when it can. */
export function gateProblem(
  pass: { visitDay: string; revokedAt: Date | null; scannedAt: Date | null },
  today: string,
): ErrorCode | null {
  if (pass.revokedAt) return 'PASS_CANCELLED';
  if (pass.scannedAt) return 'PASS_USED';
  return pass.visitDay === today ? null : 'PASS_WRONG_DAY';
}

/** The last day of the membership that covers `day`. A renewal that follows it counts too. */
export function coveredUntil(
  periods: { startsOn: string; endsOn: string }[],
  day: string,
): string | null {
  let until: string | null = null;
  for (const { startsOn, endsOn } of [...periods].sort((a, b) =>
    a.startsOn < b.startsOn ? -1 : 1,
  )) {
    if (until === null ? startsOn <= day && endsOn >= day : startsOn <= addDays(until, 1)) {
      if (until === null || endsOn > until) until = endsOn;
    }
  }
  return until;
}
