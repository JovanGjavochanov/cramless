// Date and time arithmetic for the planner, on the app's plain strings
// ("2026-12-08", "16:30"). Pure functions, no Angular.
//
// Calendar days are computed in UTC on purpose: a local date has no time zone,
// and doing the maths in UTC means a daylight-saving change can never turn
// "add one day" into 23 or 25 hours and land on the wrong date.
import { IsoDate, LocalTime, Weekday } from '../core/models';

/** Date.getUTCDay() numbers the days from Sunday = 0. */
const BY_DAY_NUMBER: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcMs(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function weekdayOf(date: IsoDate): Weekday {
  return BY_DAY_NUMBER[new Date(toUtcMs(date)).getUTCDay()];
}

/** The date `days` later (or earlier, when negative). */
export function addDays(date: IsoDate, days: number): IsoDate {
  // toISOString() is "2026-12-08T00:00:00.000Z"; the first 10 characters are the date.
  return new Date(toUtcMs(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** How many days from `from` to `to`: 1 for tomorrow, negative for the past. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  // Both are midnight UTC, so the difference is always a whole number of days.
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Minutes since midnight: "16:30" is 990. */
export function minutesOfDay(time: LocalTime): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** The time `minutes` after `time`, on the same day. */
export function timeAfter(time: LocalTime, minutes: number): LocalTime {
  const total = minutesOfDay(time) + minutes;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
