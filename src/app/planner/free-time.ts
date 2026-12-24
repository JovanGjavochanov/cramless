// When there's free time to study: the days, and the gaps between the sessions
// already on them. Used by the planner (plan.ts) and for moving a session (move.ts).
// Pure functions, no Angular.
import { Availability, AvailabilityBlock, IsoDate, StudySession } from '../core/models';
import { addDays, minutesOfDay, weekdayOf } from './dates';

/** Sessions are whole multiples of this many minutes, and never shorter. */
export const STEP = 30;

/** A stretch of one day, in minutes since midnight. */
export interface Interval {
  start: number;
  end: number;
}

/** The start (minutes since midnight) of the first free stretch of `minutes` in a day, or null. */
export function firstFree(
  day: StudyDay,
  taken: readonly Interval[],
  minutes: number,
): number | null {
  return freeGaps(day, taken).find((gap) => gap.end - gap.start >= minutes)?.start ?? null;
}

/** Whether a session's whole time is free on this day. */
export function isFree(day: StudyDay, taken: readonly Interval[], session: StudySession): boolean {
  const start = minutesOfDay(session.start);
  const end = start + session.minutes;
  return freeGaps(day, taken).some((gap) => gap.start <= start && end <= gap.end);
}

/**
 * The parts of a day's free blocks that no session takes, in time order.
 * E.g. a 16:00–20:00 block with a session at 17:00–18:00 has two gaps:
 * 16:00–17:00 and 18:00–20:00.
 */
export function freeGaps(day: StudyDay, taken: readonly Interval[]): Interval[] {
  const inOrder = [...taken].sort((a, b) => a.start - b.start);
  const gaps: Interval[] = [];
  for (const block of day.blocks) {
    let from = minutesOfDay(block.start);
    const end = minutesOfDay(block.end);
    for (const t of inOrder) {
      if (t.end <= from || t.start >= end) {
        continue; // not inside what's left of this block
      }
      if (t.start > from) {
        gaps.push({ start: from, end: t.start });
      }
      from = t.end;
    }
    if (from < end) {
      gaps.push({ start: from, end });
    }
  }
  return gaps;
}

/** A day from today up to the last deadline that has room for at least one session. */
export interface StudyDay {
  date: IsoDate;
  /** That weekday's free blocks, in start order. */
  blocks: AvailabilityBlock[];
}

/**
 * The days in [from, until) that aren't busy or a public holiday, and have a
 * block of at least STEP minutes.
 */
export function studyDays(availability: Availability, from: IsoDate, until: IsoDate): StudyDay[] {
  const busy = new Set(availability.busyDays.map((day) => day.date));
  // Rule 7. Periods are inclusive, and "YYYY-MM-DD" dates compare correctly as text.
  const holidays = availability.calendar.filter((p) => p.kind === 'holiday');
  const isHoliday = (date: IsoDate) => holidays.some((p) => p.start <= date && date <= p.end);
  const days: StudyDay[] = [];
  for (let date = from; date < until; date = addDays(date, 1)) {
    const weekday = weekdayOf(date);
    const blocks = availability.blocks
      .filter((b) => b.weekday === weekday && minutesOfDay(b.end) - minutesOfDay(b.start) >= STEP)
      .sort((a, b) => a.start.localeCompare(b.start));
    if (!busy.has(date) && !isHoliday(date) && blocks.length > 0) {
      days.push({ date, blocks });
    }
  }
  return days;
}
