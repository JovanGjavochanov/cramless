// Checks everything with a place in the week or the calendar: classes, free
// blocks, busy days and the periods of the university calendar.
import { blocksOverlap, describeBlock, WEEKDAYS } from '../availability/availability-rules';
import {
  AvailabilityBlock,
  BusyDay,
  CalendarPeriod,
  CalendarPeriodKind,
  ClassKind,
  ClassMeeting,
  LocalTime,
} from '../core/models';
import { asObject, readDate, readOneOf, readString, readTime } from './readers';

const CLASS_KINDS: readonly ClassKind[] = ['lecture', 'exercises'];
const PERIOD_KINDS: readonly CalendarPeriodKind[] = [
  'holiday',
  'break',
  'reading-week',
  'exam-period',
];

export function parseClassMeeting(
  value: unknown,
  path: string,
  errors: string[],
): ClassMeeting | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const meeting: ClassMeeting = {
    courseId: readString(obj, 'courseId', path, errors),
    kind: readOneOf(obj, 'kind', path, errors, CLASS_KINDS),
    weekday: readOneOf(obj, 'weekday', path, errors, WEEKDAYS),
    start: readTime(obj, 'start', path, errors),
    end: readTime(obj, 'end', path, errors),
  };
  checkTimeOrder(meeting, path, errors);
  return meeting;
}

export function parseAvailabilityBlock(
  value: unknown,
  path: string,
  errors: string[],
): AvailabilityBlock | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const block: AvailabilityBlock = {
    id: readString(obj, 'id', path, errors),
    weekday: readOneOf(obj, 'weekday', path, errors, WEEKDAYS),
    start: readTime(obj, 'start', path, errors),
    end: readTime(obj, 'end', path, errors),
  };
  checkTimeOrder(block, path, errors);
  return block;
}

export function parseBusyDay(value: unknown, path: string, errors: string[]): BusyDay | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const day: BusyDay = { date: readDate(obj, 'date', path, errors) };
  // Optional: only read it when it's there.
  if (obj['reason'] !== undefined) {
    day.reason = readString(obj, 'reason', path, errors);
  }
  return day;
}

export function parseCalendarPeriod(
  value: unknown,
  path: string,
  errors: string[],
): CalendarPeriod | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const period: CalendarPeriod = {
    name: readString(obj, 'name', path, errors),
    kind: readOneOf(obj, 'kind', path, errors, PERIOD_KINDS),
    start: readDate(obj, 'start', path, errors),
    end: readDate(obj, 'end', path, errors),
  };
  // "YYYY-MM-DD" strings sort like the dates they stand for, so `<` compares
  // them correctly. A one-day period has start === end.
  if (period.start !== '' && period.end !== '' && period.end < period.start) {
    errors.push(`${path}: end is before start`);
  }
  return period;
}

function checkTimeOrder(
  block: { start: LocalTime; end: LocalTime },
  path: string,
  errors: string[],
): void {
  // Same trick as dates: zero-padded "HH:MM" strings compare correctly.
  // `<=` also rejects an empty block (start === end).
  if (block.start !== '' && block.end !== '' && block.end <= block.start) {
    errors.push(`${path}: end must be after start (a block can't run past midnight)`);
  }
}

/** Two free blocks on the same day can't overlap, or the planner would count that time twice. */
export function checkNoOverlaps(blocks: AvailabilityBlock[], errors: string[]): void {
  blocks.forEach((block, index) => {
    // Compare each pair once: only with the blocks after this one.
    blocks.slice(index + 1).forEach((other, offset) => {
      if (blocksOverlap(block, other)) {
        errors.push(
          `blocks[${index}] and blocks[${index + 1 + offset}] overlap (${describeBlock(block)}, ${describeBlock(other)})`,
        );
      }
    });
  });
}

export function checkUniqueDates(days: BusyDay[], errors: string[]): void {
  const seen = new Set<string>();
  for (const { date } of days) {
    if (seen.has(date)) {
      errors.push(`busyDays: "${date}" is listed twice`);
    }
    seen.add(date);
  }
}
