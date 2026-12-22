// The two small forms of the availability page: a weekly free block and a busy
// day. Values and rules only (see course-form.ts for the pattern); the rules
// call the same functions as AvailabilityStore, so the form and the store agree.
import { max, min, required, schema, validate } from '@angular/forms/signals';
import { AvailabilityBlock, BusyDay, Weekday } from '../../core/models';
import { LIMITS } from '../../core/limits';
import { validDate } from '../../shared/forms/valid-date';
import { blockProblem, busyDayProblem } from '../availability-rules';

export interface BlockFormValue {
  weekday: Weekday;
  /** "HH:MM" from `<input type="time">`, or "" while empty. */
  start: string;
  end: string;
}

export function blockFormValue(): BlockFormValue {
  return { weekday: 'mon', start: '', end: '' };
}

/** `existing` is read on every check, so it always sees the current blocks. */
export function blockSchema(existing: () => readonly Omit<AvailabilityBlock, 'id'>[]) {
  return schema<BlockFormValue>((block) => {
    required(block.start, { message: 'Enter when you start.' });
    required(block.end, { message: 'Enter when you stop.' });
    // Past midnight or overlapping: shown on the end time, the field most likely to be wrong.
    validate(block.end, ({ value, valueOf }) => {
      const start = valueOf(block.start);
      if (start === '' || value() === '') {
        return undefined; // `required` already says what's missing
      }
      const problem = blockProblem(
        { weekday: valueOf(block.weekday), start, end: value() },
        existing(),
      );
      return problem === null ? undefined : { kind: 'block', message: problem };
    });
  });
}

export interface BusyDayFormValue {
  /** "YYYY-MM-DD" from `<input type="date">`, or "" while empty. */
  date: string;
  reason: string;
}

export function busyDayFormValue(): BusyDayFormValue {
  return { date: '', reason: '' };
}

/** A blank reason is left out, since the model's `reason` is optional. */
export function busyDayFromForm(value: BusyDayFormValue): BusyDay {
  const reason = value.reason.trim();
  return reason === '' ? { date: value.date } : { date: value.date, reason };
}

export function busyDaySchema(existing: () => readonly BusyDay[]) {
  return schema<BusyDayFormValue>((day) => {
    required(day.date, { message: 'Choose the day.' });
    validDate(day.date);
    validate(day.date, ({ value }) => {
      const problem = value() === '' ? null : busyDayProblem(value(), existing());
      return problem === null ? undefined : { kind: 'duplicate', message: problem };
    });
  });
}

export interface DailyLimitFormValue {
  /** Empty (null) means no limit. */
  hours: number | null;
}

/** The daily limit is optional; when given, it's in range and in half hours like sessions. */
export const dailyLimitSchema = schema<DailyLimitFormValue>((limit) => {
  const { min: low, max: high } = LIMITS.dailyLimitHours;
  const message = `Enter from ${low} to ${high} hours, or leave it empty for no limit.`;
  min(limit.hours, low, { message });
  max(limit.hours, high, { message });
  validate(limit.hours, ({ value }) => {
    const hours = value();
    // The planner works in half hours, so 2.25 would quietly become 2.
    return hours !== null && !Number.isInteger(hours * 2)
      ? { kind: 'half-hours', message: 'Use whole or half hours, like 3 or 3.5.' }
      : undefined;
  });
});
