import { Component, computed, ElementRef, input, output, viewChild } from '@angular/core';
import { SessionStatus, StudySession } from '../../core/models';
import { timeAfter } from '../../planner/dates';
import { SessionLabel } from '../session-label';

/** One study session in the calendar: when, which course, what to work on, and how it went. */
@Component({
  selector: 'app-session-card',
  template: `
    <!-- tabindex="-1": focus can be moved here after marking, when the pressed button is gone. -->
    <article
      #card
      tabindex="-1"
      class="card"
      [class.project]="label().kind === 'Project'"
      [class.marked]="session().status !== 'planned'"
    >
      <p class="time">{{ session().start }}–{{ end() }}</p>
      <h3>{{ label().title }}</h3>
      <p class="meta">
        {{ label().course }} · {{ label().kind }} · {{ session().minutes }} min
        @if (session().pinned) {
          · <strong>Pinned</strong>
        }
      </p>
      @if (session().status !== 'planned') {
        <p class="status">{{ session().status === 'done' ? '✓ Done' : '✗ Missed' }}</p>
        @if (markable()) {
          <div class="actions">
            <button
              type="button"
              class="secondary"
              [attr.aria-label]="'Undo: ' + what()"
              (click)="mark('planned')"
            >
              Undo
            </button>
          </div>
        }
      } @else if (markable() || pinnable()) {
        <!-- The names repeat the topic and time, since a day can have several
             "Done" buttons; they start with the visible word (WCAG label in name). -->
        <div class="actions">
          @if (markable()) {
            <button type="button" [attr.aria-label]="'Done: ' + what()" (click)="mark('done')">
              Done
            </button>
            <button
              type="button"
              class="secondary"
              [attr.aria-label]="'Missed: ' + what()"
              (click)="mark('missed')"
            >
              Missed
            </button>
          }
          @if (pinnable()) {
            <!-- A toggle: the name stays "Pin …" and aria-pressed says whether it's on. -->
            <button
              type="button"
              class="secondary"
              [attr.aria-pressed]="session().pinned"
              [attr.aria-label]="'Pin: ' + what()"
              (click)="pinToggled.emit()"
            >
              {{ session().pinned ? 'Unpin' : 'Pin' }}
            </button>
          }
        </div>
      }
    </article>
  `,
  styles: `
    .card {
      padding: 0.5rem 0.625rem;
      border: 1px solid var(--border);
      border-left: 4px solid var(--accent);
      border-radius: 0.375rem;
      background: var(--surface);
    }
    /* Projects get a dashed edge, so the difference isn't shown by colour alone. */
    .card.project {
      border-left-style: dashed;
    }
    /* Marked sessions step back; the ✓/✗ text says why, not the colour. */
    .card.marked {
      border-left-color: var(--border);
      background: transparent;
    }
    p,
    h3 {
      margin: 0;
    }
    h3 {
      font-size: 0.9375rem;
      line-height: 1.3;
      /* Long words are hyphenated ("Program-ming", the page is lang="en"); a word with
         no place to hyphenate still breaks rather than widening the column. */
      hyphens: auto;
      overflow-wrap: break-word;
    }
    .time,
    .meta,
    .status {
      font-size: 0.8125rem;
      color: var(--text-muted);
    }
    .time {
      font-variant-numeric: tabular-nums;
    }
    .status {
      font-weight: 700;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      margin-top: 0.375rem;
    }
    .actions button {
      padding: 0.25rem 0.625rem; /* still over 24px tall, the WCAG target size */
      font-size: 0.875rem;
    }
    .actions .secondary {
      color: var(--text);
      background: transparent;
      border: 1px solid var(--text-muted); /* over 3:1, so the button's edge can be seen */
    }
  `,
})
export class SessionCard {
  readonly session = input.required<StudySession>();
  readonly label = input.required<SessionLabel>();
  /** Whether it can be marked yet: only today's and past sessions can. */
  readonly markable = input(false);
  /** Whether it can be pinned to its time, so re-planning never moves or drops it. */
  readonly pinnable = input(false);

  /** Done or missed, or "planned" to take the mark back. */
  readonly marked = output<SessionStatus>();
  readonly pinToggled = output();

  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  protected readonly end = computed(() => timeAfter(this.session().start, this.session().minutes));
  protected readonly what = computed(() => `${this.label().title}, ${this.session().start}`);

  protected mark(status: SessionStatus): void {
    this.marked.emit(status);
    // The button that had focus disappears once the mark changes; keep focus on this session.
    this.card().nativeElement.focus();
  }
}
