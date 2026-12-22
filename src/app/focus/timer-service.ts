// The one running timer for the whole app, so it keeps going while the user
// moves between pages, and the relax-zone guard can ask it whether a break is on.
// State pattern as in the stores: a private signal, read-only views, and
// methods that replace the state with the result of a pure function (timer.ts).
// Not saved: reloading the page resets the timer.
import { computed, DestroyRef, inject, InjectionToken, Service, signal } from '@angular/core';
import {
  advance,
  initialTimer,
  isRunning,
  pause,
  Phase,
  relaxOpen,
  remainingMs,
  skip,
  start,
  TIMER_PRESETS,
  TimerPreset,
} from './timer';
import { TimerAlert } from './timer-alert';

/** The time in ms, behind a token so tests can move time by hand. */
export const CLOCK = new InjectionToken<() => number>('CLOCK', { factory: () => () => Date.now() });

@Service()
export class TimerService {
  readonly #clock = inject(CLOCK);
  readonly #alert = inject(TimerAlert);

  readonly #preset = signal<TimerPreset>('short');
  readonly #state = signal(initialTimer(TIMER_PRESETS.short));
  /** The last time the timer looked at the clock; the display reads it. */
  readonly #now = signal(this.#clock());
  #interval: ReturnType<typeof setInterval> | null = null;

  readonly preset = this.#preset.asReadonly();
  readonly phase = computed<Phase>(() => this.#state().phase);
  readonly completedRounds = computed(() => this.#state().completedRounds);
  readonly running = computed(() => isRunning(this.#state()));
  readonly remainingMs = computed(() => remainingMs(this.#state(), this.#now()));
  readonly relaxOpen = computed(() => relaxOpen(this.#state()));
  readonly settings = computed(() => TIMER_PRESETS[this.#preset()]);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.#stopTicking());
  }

  start(): void {
    this.#alert.prepare();
    this.#state.update((s) => start(s, this.#clock()));
    this.#startTicking();
  }

  pause(): void {
    this.#state.update((s) => pause(s, this.#clock()));
  }

  /** Ends the current phase now (e.g. to start a break early). */
  skip(): void {
    this.#alert.prepare();
    this.#state.update((s) => skip(s, this.#clock(), this.settings()));
    // Ticking, because a break that starts this way runs without Start being pressed.
    this.#startTicking();
  }

  /** Switches between 25/5 and 50/10, starting over from the first round. */
  usePreset(preset: TimerPreset): void {
    this.#preset.set(preset);
    this.#state.set(initialTimer(TIMER_PRESETS[preset]));
    this.tick();
  }

  /** Reads the clock and moves on any phase that ended. Called every second while running. */
  tick(): void {
    const now = this.#clock();
    this.#now.set(now);
    const before = this.phase();
    this.#state.update((s) => advance(s, now, this.settings()));
    // Only a phase that ran out changes here: skip() and usePreset() change it before the tick.
    if (this.phase() !== before) {
      this.#alert.phaseEnded(this.phase());
    }
  }

  #startTicking(): void {
    this.tick();
    this.#interval ??= setInterval(() => this.tick(), 1000);
  }

  #stopTicking(): void {
    if (this.#interval !== null) {
      clearInterval(this.#interval);
      this.#interval = null;
    }
  }
}
