/**
 * The time that club content is shown for. Logins, codes and expiry use the real clock,
 * so a demo date never makes one of them last longer.
 */
export class Clock {
  private readonly offset: number;

  constructor({ DEMO_NOW }: { DEMO_NOW?: string }) {
    this.offset = DEMO_NOW ? Date.parse(DEMO_NOW) - Date.now() : 0;
  }

  now(): Date {
    return new Date(Date.now() + this.offset);
  }
}
