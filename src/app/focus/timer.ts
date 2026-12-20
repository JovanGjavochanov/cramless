// The focus timer's rules, as pure functions of a state and the time "now"
// (milliseconds, like Date.now()). No Angular and no clock of its own, so every
// rule can be tested by passing in the time.
//
// 1. A round is a focus phase. After it, a short break starts by itself, or a
//    long break after every `roundsBeforeLongBreak` rounds.
// 2. After a break, the next focus round waits until the user presses Start:
//    a break that ran over shouldn't eat into focus time unnoticed.
// 3. The end time is stored, not a countdown, so a tab that was asleep still
//    shows the right time when it wakes up. Phases that ended while it slept
//    are caught up in order.
// 4. The relax zone is open only while a break is running: a paused break
//    would otherwise keep it open all evening.

export type Phase = 'focus' | 'short-break' | 'long-break';

export interface TimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  roundsBeforeLongBreak: number;
}

/** 25/5 is the classic Pomodoro; 50/10 is the longer option from the proposal. */
export const TIMER_PRESETS = {
  short: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, roundsBeforeLongBreak: 4 },
  long: { focusMinutes: 50, shortBreakMinutes: 10, longBreakMinutes: 20, roundsBeforeLongBreak: 4 },
} as const satisfies Record<string, TimerSettings>;

export type TimerPreset = keyof typeof TIMER_PRESETS;

export interface TimerState {
  phase: Phase;
  /** Focus rounds finished so far. */
  completedRounds: number;
  /** While running: when the phase ends (ms). Null while paused or not started. */
  endsAt: number | null;
  /** While paused: the time left in the phase (ms). */
  remainingMs: number;
}

const MINUTE = 60_000;

export function phaseMinutes(phase: Phase, settings: TimerSettings): number {
  switch (phase) {
    case 'focus':
      return settings.focusMinutes;
    case 'short-break':
      return settings.shortBreakMinutes;
    case 'long-break':
      return settings.longBreakMinutes;
  }
}

/** A new timer: the first focus round, not started. */
export function initialTimer(settings: TimerSettings): TimerState {
  return {
    phase: 'focus',
    completedRounds: 0,
    endsAt: null,
    remainingMs: settings.focusMinutes * MINUTE,
  };
}

export function isRunning(state: TimerState): boolean {
  return state.endsAt !== null;
}

export function remainingMs(state: TimerState, now: number): number {
  return state.endsAt === null ? state.remainingMs : Math.max(0, state.endsAt - now);
}

export function start(state: TimerState, now: number): TimerState {
  return isRunning(state) ? state : { ...state, endsAt: now + state.remainingMs };
}

export function pause(state: TimerState, now: number): TimerState {
  return isRunning(state)
    ? { ...state, endsAt: null, remainingMs: remainingMs(state, now) }
    : state;
}

/** Brings the state up to `now`: every phase that has ended moves on (rules 1–3). */
export function advance(state: TimerState, now: number, settings: TimerSettings): TimerState {
  let current = state;
  while (current.endsAt !== null && current.endsAt <= now) {
    current = next(current, current.endsAt, settings);
  }
  return current;
}

/** Ends the current phase at `now`, as if its time were up. */
export function skip(state: TimerState, now: number, settings: TimerSettings): TimerState {
  return next(state, now, settings);
}

/** The phase after this one, starting at `at` (ms). */
function next(state: TimerState, at: number, settings: TimerSettings): TimerState {
  if (state.phase === 'focus') {
    const completedRounds = state.completedRounds + 1;
    const phase: Phase =
      completedRounds % settings.roundsBeforeLongBreak === 0 ? 'long-break' : 'short-break';
    // Rule 1: the break starts by itself.
    return {
      phase,
      completedRounds,
      endsAt: at + phaseMinutes(phase, settings) * MINUTE,
      remainingMs: 0,
    };
  }
  // Rule 2: the next round waits for Start.
  return {
    phase: 'focus',
    completedRounds: state.completedRounds,
    endsAt: null,
    remainingMs: settings.focusMinutes * MINUTE,
  };
}

/** Rule 4. */
export function relaxOpen(state: TimerState): boolean {
  return state.phase !== 'focus' && isRunning(state);
}

/** "04:59" for the display; rounded up, so it never shows 00:00 while time is left. */
export function clockText(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}
