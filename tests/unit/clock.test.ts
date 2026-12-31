import { describe, expect, it } from 'vitest';
import { Clock, processStart } from '../../src/server/clock.ts';

const DEMO_NOW = '2026-12-06T10:30:00+02:00';

describe('the club clock', () => {
  it('is the real time without a demo date', () => {
    expect(Math.abs(new Clock({}).now().getTime() - Date.now())).toBeLessThan(50);
  });

  it('gives two clocks made at different moments the same time', async () => {
    const first = new Clock({ DEMO_NOW }, processStart());
    await new Promise((done) => setTimeout(done, 80));
    const second = new Clock({ DEMO_NOW }, processStart());
    const apart = Math.abs(second.now().getTime() - first.now().getTime());
    expect(apart).toBeLessThan(20);
    expect(first.now().getTime()).toBeGreaterThan(Date.parse(DEMO_NOW));
  });
});
