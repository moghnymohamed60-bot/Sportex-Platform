/** Counts calls in memory, so each server process has its own counts. */
export class RateLimit {
  private readonly windows = new Map<string, { count: number; ends: number }>();

  /** False when the caller has used up the calls of this window. */
  allow(key: string, [count, ms]: readonly [count: number, ms: number]): boolean {
    const now = Date.now();
    if (this.windows.size > 10_000) this.clean(now);
    const window = this.windows.get(key);
    if (!window || window.ends <= now) {
      this.windows.set(key, { count: 1, ends: now + ms });
      return true;
    }
    window.count += 1;
    return window.count <= count;
  }

  private clean(now: number) {
    for (const [key, { ends }] of this.windows) if (ends <= now) this.windows.delete(key);
  }
}
