// How dates and times are written in the data: "YYYY-MM-DD" and "HH:MM".
import { IsoDate, LocalTime } from '../core/models';

const DATE_FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "YYYY-MM-DD" and a day that exists: "2027-02-30" fails, "2028-02-29" passes. */
export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') {
    return false;
  }
  const match = DATE_FORMAT.exec(value);
  if (match === null) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** "HH:MM" on a 24-hour clock, from "00:00" to "23:59". */
export function isLocalTime(value: unknown): value is LocalTime {
  return typeof value === 'string' && TIME_FORMAT.test(value);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}
