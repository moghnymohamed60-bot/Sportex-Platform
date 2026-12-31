import { createLogger } from './logger';
import type { Services } from './services';

const MINUTE = 60_000;

/** Work that nobody asks for. Each job can run twice at once without harm. */
export function startJobs(s: Services) {
  const logger = createLogger('Jobs');
  const jobs: [name: string, everyMs: number, run: () => Promise<unknown>][] = [
    ['release unpaid courts', MINUTE, () => s.bookings.releaseExpired()],
    ['release unpaid trip seats', MINUTE, () => s.trips.releaseExpired()],
    ['send refunds', 5 * MINUTE, () => s.payments.refundDue()],
    ['remind of check-ups', 15 * MINUTE, () => s.recovery.remind()],
    ['remove old uploads', 60 * MINUTE, () => s.switches.removeOldDrafts()],
    ['remove unfinished medical files', 60 * MINUTE, () => s.medicalFiles.removeUnfinished()],
    ['remove deleted accounts', 60 * MINUTE, () => s.account.anonymiseDue()],
  ];
  const timers = jobs.map(([name, every, run]) => {
    const timer = setInterval(() => {
      run().catch((error: unknown) => logger.error(`Could not ${name}`, (error as Error).stack));
    }, every);
    timer.unref();
    return timer;
  });
  return () => timers.forEach((timer) => clearInterval(timer));
}
