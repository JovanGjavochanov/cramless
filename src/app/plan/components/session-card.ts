import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { IsoDate, SessionStatus, StudySession } from '../../core/models';
import { timeAfter } from '../../planner/dates';
import { Icon } from '../../shared/icon';
import { SessionLabel } from '../session-label';
import { MoveForm } from './move-form';

/** Badge colours, as on my.uacs; the badge's text already says the kind. */
const KIND_COLOURS: Record<SessionLabel['kind'], string> = {
  Topic: 'violet',
  Project: 'cyan',
  Review: 'warn',
};

/** One study session in the calendar: when, which course, what to work on, and how it went. */
@Component({
  selector: 'app-session-card',
  imports: [Icon, MoveForm],
  template: `
    <!-- tabindex="-1": focus can be moved here after marking, when the pressed button is gone. -->
    <article #card tabindex="-1" class="session" [class.marked]="session().status !== 'planned'">
      <p class="chips">
        <span class="badge time"><app-icon name="free" />{{ session().start }}–{{ end() }}</span
        >&ngsp;
        <span [class]="'badge ' + kindColour()">{{ label().kind }}</span>
        @if (session().pinned) {
          &ngsp;<span class="badge"><app-icon name="pin" />Pinned</span>
        }
      </p>
      <h3>{{ label().title }}</h3>
      <p class="meta">
        <span class="code">{{ label().course }}</span> ·
        <span class="minutes">{{ session().minutes }} min</span>
      </p>
      @if (session().status !== 'planned') {
        <p>
          <strong class="badge" [class.ok]="session().status === 'done'">{{
            session().status === 'done' ? '✓ Done' : '✗ Missed'
          }}</strong>
        </p>
        @if (markable()) {
          <div class="actions">
            <button
              type="button"
              class="secondary small"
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
            <button
              type="button"
              class="small"
              [attr.aria-label]="'Done: ' + what()"
              (click)="mark('done')"
            >
              Done
            </button>
            <button
              type="button"
              class="secondary small"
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
              class="secondary small"
              [attr.aria-pressed]="session().pinned"
              [attr.aria-label]="'Pin: ' + what()"
              (click)="pinToggled.emit()"
            >
              {{ session().pinned ? 'Unpin' : 'Pin' }}
            </button>
          }
          @if (movable()) {
            <!-- The way to move a session without dragging: by keyboard, screen reader
                 or touch, and to days that aren't in this week. -->
            <button
              type="button"
              class="secondary small"
              [attr.aria-expanded]="moving()"
              [attr.aria-label]="'Move: ' + what()"
              (click)="moving.set(!moving())"
            >
              Move
            </button>
          }
        </div>
        @if (movable() && moving()) {
          <app-move-form
            [sessionId]="session().id"
            (moved)="move($event)"
            (cancelled)="cancelMove()"
          />
        }
      }
    </article>
  `,
  styles: `
    .session {
      display: grid;
      gap: 0.375rem;
      padding: 0.5rem;
      background: var(--inset);
      border: 1px solid var(--border);
      border-radius: var(--radius-small);
    }
    /* Marked sessions step back; the ✓/✗ text says why, not the colour. */
    .session.marked {
      background: transparent;
      border-style: dashed;
    }
    .badge {
      --icon-size: 0.875rem;
    }
    .time {
      font-variant-numeric: tabular-nums;
    }
    .time,
    .minutes {
      white-space: nowrap;
    }
    h3 {
      font-size: 0.9375rem;
      line-height: 1.3;
      /* Long words are hyphenated ("Program-ming", the page is lang="en"); a word with
         no place to hyphenate still breaks rather than widening the column. */
      hyphens: auto;
      overflow-wrap: break-word;
    }
    .meta {
      font-size: 0.8125rem;
      color: var(--text-muted);
    }
    .actions {
      gap: 0.25rem;
    }
    /* Keeps a focused button above the message that sticks to the bottom of the week page. */
    button {
      scroll-margin-bottom: 8rem;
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
  /** Whether it can go to another day. */
  readonly movable = input(false);

  protected readonly kindColour = computed(() => KIND_COLOURS[this.label().kind]);

  /** Done or missed, or "planned" to take the mark back. */
  readonly marked = output<SessionStatus>();
  readonly pinToggled = output();
  /** The day to move it to. */
  readonly moved = output<IsoDate>();

  /** Whether the form with the days is open. */
  protected readonly moving = signal(false);

  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  protected readonly end = computed(() => timeAfter(this.session().start, this.session().minutes));
  protected readonly what = computed(() => `${this.label().title}, ${this.session().start}`);

  /** Closed here: another session can take this time, and it would get this card with the form open. */
  protected move(date: IsoDate): void {
    this.moving.set(false);
    this.moved.emit(date);
  }

  protected cancelMove(): void {
    this.moving.set(false);
    this.card().nativeElement.focus(); // the focused button went away with the form
  }

  protected mark(status: SessionStatus): void {
    this.marked.emit(status);
    // The button that had focus disappears once the mark changes; keep focus on this session.
    this.card().nativeElement.focus();
  }
}
