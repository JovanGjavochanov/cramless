import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { clockText, Phase, phaseMinutes, TimerPreset } from './timer';
import { TimerAlert } from './timer-alert';
import { TimerService } from './timer-service';

const PHASE_NAMES: Record<Phase, string> = {
  focus: 'Focus',
  'short-break': 'Short break',
  'long-break': 'Long break',
};

/** The focus timer: study, then a break, with the relax zone open during breaks. */
@Component({
  selector: 'app-focus-page',
  imports: [RouterLink],
  template: `
    <h1>Focus timer</h1>

    <section class="card timer" aria-labelledby="phase-name">
      <h2 id="phase-name">{{ phaseName() }}</h2>
      <!-- Not a live region: it changes every second. The status below says when the phase changes. -->
      <p class="clock" aria-describedby="phase-name">{{ clock() }}</p>
      <p class="round">Round {{ round() }} of {{ timer.settings().roundsBeforeLongBreak }}</p>

      <div class="actions">
        @if (timer.running()) {
          <button type="button" (click)="timer.pause()">Pause</button>
        } @else {
          <button type="button" (click)="timer.start()">Start</button>
        }
        <button type="button" class="secondary" (click)="timer.skip()">
          {{ timer.phase() === 'focus' ? 'Take the break now' : 'End the break' }}
        </button>
      </div>
    </section>

    <p role="status">{{ status() }}</p>

    @if (timer.relaxOpen()) {
      <p><a routerLink="/relax">Go to the relax zone</a> until the break ends.</p>
    } @else {
      <p class="hint">The relax zone opens during a running break.</p>
    }

    <fieldset class="card">
      <legend>Length</legend>
      @for (option of presets; track option.id) {
        <label class="choice">
          <input
            type="radio"
            name="preset"
            [value]="option.id"
            [checked]="timer.preset() === option.id"
            (change)="timer.usePreset(option.id)"
          />
          {{ option.label }}
        </label>
      }
      <p class="hint">Changing the length starts over from round 1.</p>
    </fieldset>

    <label class="choice">
      <input
        type="checkbox"
        [checked]="alert.soundOn()"
        (change)="alert.setSound(sound.checked)"
        #sound
      />
      Play a sound when the time is up
    </label>
  `,
  styles: `
    :host {
      max-width: 34rem;
    }
    .timer {
      padding-block: 2rem;
      text-align: center;
    }
    .timer h2 {
      color: var(--accent-text);
    }
    .clock {
      font-size: clamp(3rem, 18vw, 5.5rem);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.03em;
      line-height: 1;
    }
    .round {
      color: var(--text-muted);
    }
    .actions {
      justify-content: center;
    }
  `,
})
export class FocusPage {
  protected readonly timer = inject(TimerService);
  protected readonly alert = inject(TimerAlert);

  protected readonly presets: { id: TimerPreset; label: string }[] = [
    { id: 'short', label: '25 minutes of focus, 5-minute breaks' },
    { id: 'long', label: '50 minutes of focus, 10-minute breaks' },
  ];

  protected readonly phaseName = computed(() => PHASE_NAMES[this.timer.phase()]);
  protected readonly clock = computed(() => clockText(this.timer.remainingMs()));
  /** The round in progress, or the one just finished during its break. */
  protected readonly round = computed(() => {
    const per = this.timer.settings().roundsBeforeLongBreak;
    const done = this.timer.completedRounds();
    return this.timer.phase() === 'focus' ? (done % per) + 1 : ((done - 1) % per) + 1;
  });
  /** Read out when the phase or running state changes, not every second. */
  protected readonly status = computed(() => {
    const minutes = phaseMinutes(this.timer.phase(), this.timer.settings());
    if (!this.timer.running()) {
      return this.timer.phase() === 'focus'
        ? `Ready: ${minutes} minutes of focus. Press Start.`
        : `${this.phaseName()} paused.`;
    }
    return this.timer.phase() === 'focus'
      ? `Focus started: ${minutes} minutes.`
      : `${this.phaseName()}: the relax zone is open.`;
  });
}
