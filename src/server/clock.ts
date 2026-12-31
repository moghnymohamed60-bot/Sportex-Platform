/**
 * The time that club content is shown for. Logins, codes and expiry use the real clock,
 * so a demo date never makes one of them last longer.
 */
export class Clock {
  private readonly offset: number;

  /** `start` is the real moment that `DEMO_NOW` stands for. */
  constructor({ DEMO_NOW }: { DEMO_NOW?: string }, start = Date.now()) {
    this.offset = DEMO_NOW ? Date.parse(DEMO_NOW) - start : 0;
  }

  now(): Date {
    return new Date(Date.now() + this.offset);
  }
}

/**
 * When this process started. Pages and routes each make their own services, so their demo
 * clocks must count from the same moment, or one shows as future what the other just saved.
 */
export const processStart = () => Math.round(performance.timeOrigin);
