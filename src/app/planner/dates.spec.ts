import { addDays, daysBetween, timeAfter, weekdayOf } from './dates';

describe('weekdayOf', () => {
  it.each([
    ['2026-12-06', 'sun'],
    ['2026-12-07', 'mon'],
    ['2026-12-08', 'tue'],
    ['2027-01-18', 'mon'], // the first day of the exam week
    ['2028-02-29', 'tue'], // a leap day
  ])('%s is a %s', (date, weekday) => {
    expect(weekdayOf(date)).toBe(weekday);
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-06', 1, '2026-12-07'],
    ['2026-12-31', 1, '2027-01-01'], // across the year
    ['2028-02-28', 1, '2028-02-29'], // into a leap day
    ['2027-03-01', -1, '2027-02-28'], // backwards
    ['2026-12-06', 0, '2026-12-06'],
  ])('%s + %i days is %s', (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });
});

describe('daysBetween', () => {
  it.each([
    ['2026-12-12', '2026-12-12', 0],
    ['2026-12-12', '2026-12-13', 1],
    ['2026-12-12', '2027-01-18', 37], // across the year
    ['2026-12-12', '2026-12-10', -2], // in the past
    ['2027-03-27', '2027-03-29', 2], // across a daylight-saving change in Europe
  ])('from %s to %s is %i days', (from, to, expected) => {
    expect(daysBetween(from, to)).toBe(expected);
  });
});

describe('timeAfter', () => {
  it.each([
    ['16:00', 30, '16:30'],
    ['16:45', 60, '17:45'],
    ['09:30', 90, '11:00'],
  ])('%s + %i minutes is %s', (time, minutes, expected) => {
    expect(timeAfter(time, minutes)).toBe(expected);
  });
});
