// The rules for free-time blocks and busy days, as pure functions with no
// Angular imports. The store, the forms and the saved-data validator all use
// them, so a block the form accepts is always one the store and the file accept.
import { AvailabilityBlock, BusyDay, CalendarPeriodKind, Weekday } from '../core/models';

/** Monday first, as in the Macedonian (and ISO) week. */
export const WEEKDAYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const WEEKDAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

export function weekdayName(day: Weekday): string {
  return WEEKDAY_NAMES[day];
}

/** "Tuesday 16:00–18:00", for messages and screen-reader labels. */
export function describeBlock(block: Omit<AvailabilityBlock, 'id'>): string {
  return `${weekdayName(block.weekday)} ${block.start}–${block.end}`;
}

/**
 * Two blocks overlap when they're on the same day and each starts before the
 * other ends. Blocks that only touch (16:00–18:00 and 18:00–20:00) don't overlap.
 * Zero-padded "HH:MM" strings compare like the times they stand for.
 */
export function blocksOverlap(
  a: Omit<AvailabilityBlock, 'id'>,
  b: Omit<AvailabilityBlock, 'id'>,
): boolean {
  return a.weekday === b.weekday && a.start < b.end && b.start < a.end;
}

/** The message for a block that ends at or before its start. */
export const PAST_MIDNIGHT =
  "The end must be after the start. A block can't run past midnight: split it into two days.";

/**
 * What's wrong with adding `block` next to `others`, or null when it's fine.
 * Pass the other blocks only (leave out the block itself when editing).
 */
export function blockProblem(
  block: Omit<AvailabilityBlock, 'id'>,
  others: readonly Omit<AvailabilityBlock, 'id'>[],
): string | null {
  if (block.end <= block.start) {
    return PAST_MIDNIGHT;
  }
  const clash = others.find((other) => blocksOverlap(block, other));
  return clash ? `This overlaps ${describeBlock(clash)}.` : null;
}

/** What's wrong with adding a busy day, or null when it's fine. */
export function busyDayProblem(date: string, others: readonly BusyDay[]): string | null {
  return others.some((day) => day.date === date) ? 'This day is already on the list.' : null;
}

/** How long a block is, in minutes. "16:00"–"18:30" is 150. */
export function blockMinutes(block: Omit<AvailabilityBlock, 'id'>): number {
  return minutesOfDay(block.end) - minutesOfDay(block.start);
}

function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Blocks in week order: by weekday, then by start time. Returns a new array. */
export function sortBlocks<T extends Omit<AvailabilityBlock, 'id'>>(blocks: readonly T[]): T[] {
  return [...blocks].sort(
    (a, b) =>
      WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday) || a.start.localeCompare(b.start),
  );
}

const PERIOD_KIND_LABELS: Record<CalendarPeriodKind, string> = {
  holiday: 'Holiday',
  break: 'Break',
  'reading-week': 'Reading week',
  'exam-period': 'Exams',
};

export function periodKindLabel(kind: CalendarPeriodKind): string {
  return PERIOD_KIND_LABELS[kind];
}
