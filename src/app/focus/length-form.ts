// The form for the student's own minutes: values and rules (see course-form.ts for the pattern).
// Not in timer-length.ts, because the timer service loads that at startup and
// would bring the whole forms library with it.
import { max, min, required, schema, SchemaPath, validate } from '@angular/forms/signals';
import { LIMITS } from '../core/limits';
import { requireNumber } from '../shared/forms/require-number';
import { TIMER_PRESETS, TimerSettings } from './timer';

/** The numbers the student can type. An input is null while it's empty. */
export interface LengthFormValue {
  focusMinutes: number | null;
  shortBreakMinutes: number | null;
  longBreakMinutes: number | null;
}

export function lengthFormValue(custom: TimerSettings): LengthFormValue {
  const { focusMinutes, shortBreakMinutes, longBreakMinutes } = custom;
  return { focusMinutes, shortBreakMinutes, longBreakMinutes };
}

/** Only call this after the form passed validation. */
export function settingsFromForm(value: LengthFormValue): TimerSettings {
  return {
    focusMinutes: requireNumber(value.focusMinutes),
    shortBreakMinutes: requireNumber(value.shortBreakMinutes),
    longBreakMinutes: requireNumber(value.longBreakMinutes),
    roundsBeforeLongBreak: TIMER_PRESETS.short.roundsBeforeLongBreak,
  };
}

export const lengthSchema = schema<LengthFormValue>((length) => {
  wholeMinutes(length.focusMinutes, LIMITS.focusMinutes);
  wholeMinutes(length.shortBreakMinutes, LIMITS.breakMinutes);
  wholeMinutes(length.longBreakMinutes, LIMITS.breakMinutes);
});

function wholeMinutes(path: SchemaPath<number | null>, range: { min: number; max: number }): void {
  const message = `Enter from ${range.min} to ${range.max} minutes.`;
  required(path, { message });
  min(path, range.min, { message });
  max(path, range.max, { message });
  validate(path, ({ value }) => {
    const minutes = value();
    return minutes === null || Number.isInteger(minutes)
      ? undefined
      : { kind: 'whole', message: 'Enter whole minutes.' };
  });
}
