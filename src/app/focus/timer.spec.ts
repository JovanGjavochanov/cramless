// The timer rules, one case each. Times are in ms from 0, so 25 minutes is 1_500_000.
import { TestBed } from '@angular/core/testing';
import {
  advance,
  clockText,
  initialTimer,
  pause,
  relaxOpen,
  remainingMs,
  skip,
  start,
  TIMER_PRESETS,
  TimerState,
} from './timer';
import { TimerService } from './timer-service';

const SHORT = TIMER_PRESETS.short;
const MIN = 60_000;

/** Starts at `now` and runs one focus round to its end. */
function afterOneRound(now = 0): TimerState {
  return advance(start(initialTimer(SHORT), now), now + 25 * MIN, SHORT);
}

describe('focus timer', () => {
  it('starts as 25 minutes of focus, not running', () => {
    const timer = initialTimer(SHORT);

    expect(timer.phase).toBe('focus');
    expect(remainingMs(timer, 123)).toBe(25 * MIN);
    expect(relaxOpen(timer)).toBe(false);
  });

  it('counts down while running, and keeps the time left while paused', () => {
    const running = start(initialTimer(SHORT), 0);
    expect(remainingMs(running, 10 * MIN)).toBe(15 * MIN);

    const paused = pause(running, 10 * MIN);
    expect(remainingMs(paused, 60 * MIN)).toBe(15 * MIN);
    expect(remainingMs(start(paused, 60 * MIN), 65 * MIN)).toBe(10 * MIN);
  });

  it('starts a short break by itself when a focus round ends', () => {
    const timer = afterOneRound();

    expect(timer.phase).toBe('short-break');
    expect(timer.completedRounds).toBe(1);
    expect(remainingMs(timer, 25 * MIN)).toBe(5 * MIN);
    expect(relaxOpen(timer)).toBe(true);
  });

  it('waits for Start after a break, so focus time is never lost unnoticed', () => {
    const timer = advance(afterOneRound(), 30 * MIN, SHORT);

    expect(timer.phase).toBe('focus');
    expect(timer.endsAt).toBeNull();
    expect(remainingMs(timer, 90 * MIN)).toBe(25 * MIN);
    expect(relaxOpen(timer)).toBe(false);
  });

  it('gives a long break after every 4th round', () => {
    let timer = initialTimer(SHORT);
    const phases: string[] = [];
    for (let round = 0; round < 4; round++) {
      timer = skip(start(timer, 0), 0, SHORT); // focus → break
      phases.push(timer.phase);
      timer = skip(timer, 0, SHORT); // break → focus
    }

    expect(phases).toEqual(['short-break', 'short-break', 'short-break', 'long-break']);
  });

  it('catches up on phases that ended while the tab was asleep', () => {
    // Asleep for 40 minutes: the round ended at 25, the break at 30.
    const timer = advance(start(initialTimer(SHORT), 0), 40 * MIN, SHORT);

    expect(timer.phase).toBe('focus');
    expect(timer.completedRounds).toBe(1);
  });

  it('keeps the relax zone shut during a paused break', () => {
    const paused = pause(afterOneRound(), 26 * MIN);

    expect(paused.phase).toBe('short-break');
    expect(relaxOpen(paused)).toBe(false);
  });

  it('uses the 50/10 preset', () => {
    const long = TIMER_PRESETS.long;
    const timer = advance(start(initialTimer(long), 0), 50 * MIN, long);

    expect(remainingMs(initialTimer(long), 0)).toBe(50 * MIN);
    expect(remainingMs(timer, 50 * MIN)).toBe(10 * MIN);
  });

  it('shows minutes and seconds, rounded up', () => {
    expect(clockText(25 * MIN)).toBe('25:00');
    expect(clockText(299_001)).toBe('05:00');
    expect(clockText(1)).toBe('00:01');
    expect(clockText(0)).toBe('00:00');
  });
});

describe('TimerService', () => {
  it('counts down a break that was started without pressing Start first', () => {
    vi.useFakeTimers();
    try {
      const timer = TestBed.inject(TimerService);
      timer.skip();
      vi.advanceTimersByTime(60_000);

      expect(clockText(timer.remainingMs())).toBe('04:00');
    } finally {
      vi.useRealTimers();
    }
  });
});
