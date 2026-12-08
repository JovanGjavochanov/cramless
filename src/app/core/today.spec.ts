import { toIsoDate } from './today';

describe('toIsoDate', () => {
  it('uses the local date, with zero-padded month and day', () => {
    // new Date(year, monthIndex, day, hour) is local time, like the user's clock.
    expect(toIsoDate(new Date(2026, 11, 8, 3, 0))).toBe('2026-12-08');
    expect(toIsoDate(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });

  it('is still the same day just after midnight', () => {
    expect(toIsoDate(new Date(2026, 11, 9, 0, 30))).toBe('2026-12-09');
  });
});
