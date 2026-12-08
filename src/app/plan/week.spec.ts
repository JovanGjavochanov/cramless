import { daysOfWeek, mondayOf, weekFromParam } from './week';

describe('mondayOf', () => {
  it.each([
    ['2026-12-07', '2026-12-07'], // a Monday is its own week's start
    ['2026-12-08', '2026-12-07'],
    ['2026-12-13', '2026-12-07'], // Sunday belongs to the week before, not the next
    ['2027-01-01', '2026-12-28'], // across the new year
  ])('the week of %s starts on %s', (date, monday) => {
    expect(mondayOf(date)).toBe(monday);
  });
});

describe('daysOfWeek', () => {
  it('lists the 7 dates from Monday to Sunday', () => {
    expect(daysOfWeek('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});

describe('weekFromParam (the ?week= query parameter)', () => {
  const today = '2026-12-08';

  it("is this week when there's no parameter", () => {
    expect(weekFromParam(undefined, today)).toBe('2026-12-07');
  });

  it('is the given Monday', () => {
    expect(weekFromParam('2026-12-14', today)).toBe('2026-12-14');
  });

  it('moves any other day to the Monday of its week', () => {
    expect(weekFromParam('2026-12-17', today)).toBe('2026-12-14');
  });

  it.each(['next', '2026-13-01', '2026-02-30', '14-12-2026', ''])(
    'falls back to this week for "%s", which is not a real date',
    (value) => {
      expect(weekFromParam(value, today)).toBe('2026-12-07');
    },
  );
});
