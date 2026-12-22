// How long the timer's rounds and breaks are: one of the presets, or the
// student's own minutes. What gets saved, and its check.
import { LIMITS } from '../core/limits';
import { ParseResult } from '../core/parse-result';
import { TIMER_PRESETS, TimerPreset, TimerSettings } from './timer';

export type TimerLength = TimerPreset | 'custom';

/** What gets saved: the choice, and the student's own minutes even while a preset is on. */
export interface SavedLength {
  length: TimerLength;
  custom: TimerSettings;
}

/** The custom times start as 25/5, to be changed from there. */
export const DEFAULT_LENGTH: SavedLength = { length: 'short', custom: TIMER_PRESETS.short };

interface Range {
  min: number;
  max: number;
}

/** Saved data can be anything, so it's checked with the same limits as the form. */
export function parseLength(data: unknown): ParseResult<SavedLength> {
  const { length, custom } = asRecord(data);
  const { focusMinutes, shortBreakMinutes, longBreakMinutes } = asRecord(custom);
  if (
    (length === 'short' || length === 'long' || length === 'custom') &&
    isMinutes(focusMinutes, LIMITS.focusMinutes) &&
    isMinutes(shortBreakMinutes, LIMITS.breakMinutes) &&
    isMinutes(longBreakMinutes, LIMITS.breakMinutes)
  ) {
    const { roundsBeforeLongBreak } = TIMER_PRESETS.short; // the same for every length
    const minutes = { focusMinutes, shortBreakMinutes, longBreakMinutes };
    return { ok: true, value: { length, custom: { ...minutes, roundsBeforeLongBreak } } };
  }
  return { ok: false, errors: ['timer length: expected a preset or whole minutes in range'] };
}

function asRecord(data: unknown): Record<string, unknown> {
  return typeof data === 'object' && data !== null ? { ...data } : {};
}

function isMinutes(value: unknown, range: Range): value is number {
  return Number.isInteger(value) && Number(value) >= range.min && Number(value) <= range.max;
}
