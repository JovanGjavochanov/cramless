// The two small forms of the availability page: a weekly free block and a busy
// day. Values and rules only (see course-form.ts for the pattern); the rules
// call the same functions as AvailabilityStore, so the form and the store agree.
import { required, schema, validate } from '@angular/forms/signals';
import { AvailabilityBlock, BusyDay, Weekday } from '../../core/models';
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
    validate(day.date, ({ value }) => {
      const problem = value() === '' ? null : busyDayProblem(value(), existing());
      return problem === null ? undefined : { kind: 'duplicate', message: problem };
    });
  });
}
