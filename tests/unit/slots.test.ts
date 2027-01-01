import { describe, expect, it } from 'vitest';
import { clockOf, minutes, sideBySide } from '@/lib/slots';

describe('times in the week calendar', () => {
  it('turns clock times into minutes and back', () => {
    expect(minutes('17:30')).toBe(1050);
    expect(clockOf(1050)).toBe('17:30');
    expect(clockOf(24 * 60)).toBe('23:59');
  });

  it('puts trainings at the same time side by side, and the others over the full width', () => {
    const slot = (id: string, from: string, to: string) => ({ id, from, to });
    const placed = sideBySide([
      slot('late', '19:00', '20:00'),
      slot('a', '16:00', '18:00'),
      slot('b', '17:00', '18:30'),
      slot('c', '18:00', '19:00'),
    ]);
    expect(placed.map(({ id, column, columns }) => [id, column, columns])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 2],
      ['late', 0, 1],
    ]);
  });
});
