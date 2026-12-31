import { describe, expect, it } from 'vitest';
import { clashesOf, minutesOf, occurrences } from '@/server/operations/season-rules';

const row = (id: string, change: object = {}) => ({
  id,
  teamId: id,
  weekday: 2,
  startsAt: '17:00',
  endsAt: '18:30',
  facilityId: 'hall-1',
  coachId: id,
  ...change,
});

describe('clashes in a weekly plan', () => {
  it('finds one place or one coach that is needed twice', () => {
    const kinds = clashesOf([row('a', { coachId: 'x' }), row('b', { coachId: 'x' })]).map(
      ({ kind }) => kind,
    );
    expect(kinds).toEqual(['PLACE', 'COACH']);
  });

  it('allows one after the other, another day and another place', () => {
    expect(
      clashesOf([
        row('a'),
        row('b', { startsAt: '18:30', endsAt: '19:30' }),
        row('c', { weekday: 3 }),
        row('d', { facilityId: 'hall-2' }),
        row('e', { facilityId: null }),
        row('f', { facilityId: null }),
      ]),
    ).toEqual([]);
  });
});

describe('the days of a season', () => {
  const season = {
    startsOn: '2027-01-03',
    endsOn: '2027-02-02',
    breaks: [{ startsOn: '2027-01-12', endsOn: '2027-01-14' }],
  };

  it('counts both ends and leaves the breaks out', () => {
    expect(occurrences(season, 2)).toEqual([
      '2027-01-05',
      '2027-01-19',
      '2027-01-26',
      '2027-02-02',
    ]);
    expect(occurrences(season, 0)[0]).toBe('2027-01-03');
  });

  it('starts later when a part of the season is over', () => {
    expect(occurrences(season, 2, '2027-01-20')).toEqual(['2027-01-26', '2027-02-02']);
    expect(occurrences(season, 2, '2027-03-01')).toEqual([]);
  });

  it('measures a session', () => {
    expect(minutesOf({ startsAt: '18:15', endsAt: '19:45' })).toBe(90);
  });
});
