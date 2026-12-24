// The one running timer for the whole app, so it keeps going while the user
// moves between pages, and the relax-zone guard can ask it whether a break is on.
// State pattern as in the stores: a private signal, read-only views, and
// methods that replace the state with the result of a pure function (timer.ts).
// Only the chosen length is saved: reloading the page resets the timer itself.
import { computed, DestroyRef, inject, InjectionToken, Service, signal } from '@angular/core';
import { StorageService } from '../core/storage';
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
  TimerSettings,
} from './timer';
import { TimerAlert } from './timer-alert';
import { DEFAULT_LENGTH, parseLength, SavedLength, TimerLength } from './timer-length';

/** The time in ms, behind a token so tests can move time by hand. */
export const CLOCK = new InjectionToken<() => number>('CLOCK', { factory: () => () => Date.now() });

const LENGTH_KEY = 'timer-length';

@Service()
export class TimerService {
  readonly #clock = inject(CLOCK);
  readonly #alert = inject(TimerAlert);
  readonly #storage = inject(StorageService);

  readonly #loaded = this.#storage.read(LENGTH_KEY, parseLength);
  // A length that can't be read just goes back to 25/5.
  readonly #chosen = signal<SavedLength>(
    this.#loaded.status === 'ok' ? this.#loaded.value : DEFAULT_LENGTH,
  );
  /** The choice as it's saved, for the backup. */
  readonly saved = this.#chosen.asReadonly();
  readonly length = computed(() => this.#chosen().length);
  /** The student's own times, also while a preset is on. */
  readonly custom = computed(() => this.#chosen().custom);
  readonly settings = computed<TimerSettings>(() => {
    const { length, custom } = this.#chosen();
    return length === 'custom' ? custom : TIMER_PRESETS[length];
  });

  readonly #state = signal(initialTimer(this.settings()));
  /** The last time the timer looked at the clock; the display reads it. */
  readonly #now = signal(this.#clock());
  #interval: ReturnType<typeof setInterval> | null = null;

  readonly phase = computed<Phase>(() => this.#state().phase);
  readonly completedRounds = computed(() => this.#state().completedRounds);
  readonly running = computed(() => isRunning(this.#state()));
  readonly remainingMs = computed(() => remainingMs(this.#state(), this.#now()));
  readonly relaxOpen = computed(() => relaxOpen(this.#state()));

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

  /** Switches between the presets and the student's own times. */
  useLength(length: TimerLength): void {
    this.#choose({ ...this.#chosen(), length });
  }

  /** Sets the student's own times and switches to them. */
  useCustom(custom: TimerSettings): void {
    this.#choose({ length: 'custom', custom });
  }

  /** Takes over a backup's length. Returns false when the browser couldn't save it. */
  restore(saved: SavedLength): boolean {
    return this.#choose(saved);
  }

  /** Back to 25/5, for "delete everything". */
  reset(): void {
    this.#choose(DEFAULT_LENGTH);
  }

  /** Any change of length starts over from the first round. */
  #choose(chosen: SavedLength): boolean {
    this.#chosen.set(chosen);
    const written = this.#storage.write(LENGTH_KEY, chosen);
    this.#state.set(initialTimer(this.settings()));
    this.tick();
    return written;
  }

  /** Reads the clock and moves on any phase that ended. Called every second while running. */
  tick(): void {
    const now = this.#clock();
    this.#now.set(now);
    const before = this.phase();
    this.#state.update((s) => advance(s, now, this.settings()));
    // Only a phase that ran out changes here: skip() and #choose() change it before the tick.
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
