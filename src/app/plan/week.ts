// Weeks for the calendar: a week is named by its Monday ("2026-12-14"), which
// is also what the ?week= query parameter holds. Pure functions.
import { IsoDate, Weekday } from '../core/models';
import { addDays, weekdayOf } from '../planner/dates';

/** Days after Monday, for each weekday. */
const OFFSET: Record<Weekday, number> = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };

/** The Monday of the week `date` is in. Weeks run Monday to Sunday, as in Macedonia. */
export function mondayOf(date: IsoDate): IsoDate {
  return addDays(date, -OFFSET[weekdayOf(date)]);
}

/** The 7 dates of the week that starts on `monday`. */
export function daysOfWeek(monday: IsoDate): IsoDate[] {
  return [0, 1, 2, 3, 4, 5, 6].map((days) => addDays(monday, days));
}

/**
 * The week to show for a ?week= value. Anyone can type into the address bar,
 * so the value is checked: anything that isn't a real date shows this week.
 */
export function weekFromParam(param: string | undefined, today: IsoDate): IsoDate {
  return param !== undefined && isRealDate(param) ? mondayOf(param) : mondayOf(today);
}

/** "YYYY-MM-DD" and a day that exists: 2026-02-30 would roll over to March, so it doesn't survive the round trip. */
function isRealDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}
