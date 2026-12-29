import { describe, expect, it } from 'vitest';
import { ageOn, todayIn, weekStart, zonedToUtc } from '../../src/lib/time.ts';
import { engineOf } from '../../src/server/db/engine.ts';
import { drop } from '../../scripts/db.ts';

describe('club time', () => {
  it('follows winter and summer time in Cairo', () => {
    expect(zonedToUtc('2026-12-06', '18:15').toISOString()).toBe('2026-12-06T16:15:00.000Z');
    expect(zonedToUtc('2026-07-06', '18:15').toISOString()).toBe('2026-07-06T15:15:00.000Z');
  });
  it('knows the club day just after midnight', () => {
    expect(todayIn('Africa/Cairo', new Date('2026-12-06T22:30:00Z'))).toBe('2026-12-07');
  });
  it('turns 21 on the birthday, not the day before', () => {
    expect(ageOn('2031-03-13', '2010-03-14')).toBe(20);
    expect(ageOn('2031-03-14', '2010-03-14')).toBe(21);
  });
  it('starts the week on Saturday', () => {
    expect(weekStart('2026-12-11')).toBe('2026-12-05');
    expect(weekStart('2026-12-05')).toBe('2026-12-05');
  });
});

describe('settings', () => {
  const DATABASE_URL = 'mysql://root@localhost/sportex_web';
  it('picks the engine from the address', () => {
    expect(engineOf(DATABASE_URL)).toBe('mysql');
    expect(engineOf('postgresql://a@b/c')).toBe('postgresql');
    expect(() => engineOf('file:./dev.db')).toThrow();
  });
  it('never drops a real database', async () => {
    await expect(drop(DATABASE_URL)).rejects.toThrow(/Refusing/);
  });
});
