import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { IsoDate, SessionStatus, StudySession } from '../../core/models';
import { SessionLabel } from '../session-label';
import { SessionCard } from './session-card';

/** One day of the week calendar, ready to show. Built by the week page. */
export interface CalendarDay {
  date: IsoDate;
  isToday: boolean;
  /** Before today: only sessions that were kept in the saved plan show up here. */
  isPast: boolean;
  /** Today and earlier: sessions can be marked done or missed. */
  markable: boolean;
  /** Today and later: planned sessions can be pinned. */
  pinnable: boolean;
  sessions: { session: StudySession; label: SessionLabel; movable: boolean }[];
}

/** A mark on one session, passed up from the card to the page. */
export interface MarkEvent {
  id: string;
  status: SessionStatus;
}

/** A session to move to another day, from dragging or from the card's Move form. */
export interface MoveEvent {
  id: string;
  date: IsoDate;
}

/** A day's heading and its sessions, or a line saying there are none. */
@Component({
  selector: 'app-day-column',
  imports: [CdkDrag, CdkDropList, DatePipe, SessionCard],
  template: `
    <!-- The whole day is the drop area, so an empty day works too. No sorting: the
         planner decides the time, so the place inside the day has no meaning. -->
    <section
      class="day"
      [class.today]="day().isToday"
      cdkDropList
      cdkDropListSortingDisabled
      (cdkDropListDropped)="drop($event)"
    >
      <!-- aria-current="date" tells screen readers this is today, not only the colour. -->
      <!-- &ngsp; keeps a real space between the spans (Angular drops whitespace-only
           text between elements), so a screen reader says "Monday 7 Dec", not "Monday7 Dec". -->
      <h2 [attr.aria-current]="day().isToday ? 'date' : null">
        <span>{{ day().date | date: 'EEEE' }}</span>&ngsp;<span class="date">{{
          day().date | date: 'd MMM'
        }}</span>
        @if (day().isToday) {
          &ngsp;<span class="badge solid">Today</span>
        }
      </h2>
      @if (day().sessions.length === 0) {
        <p class="none">{{ day().isPast ? 'Past' : 'Nothing planned' }}</p>
      } @else {
        <ul>
          @for (item of day().sessions; track item.session.id) {
            <!-- On a touch screen the drag starts after a short press, so a swipe still scrolls. -->
            <li
              cdkDrag
              [cdkDragData]="item.session.id"
              [cdkDragDisabled]="!item.movable"
              [cdkDragStartDelay]="{ touch: 300, mouse: 0 }"
            >
              <app-session-card
                [session]="item.session"
                [label]="item.label"
                [markable]="day().markable"
                [pinnable]="day().pinnable"
                [movable]="item.movable"
                (marked)="marked.emit({ id: item.session.id, status: $event })"
                (pinToggled)="pinToggled.emit(item.session.id)"
                (moved)="moved.emit({ id: item.session.id, date: $event })"
              />
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .day {
      height: 100%;
      padding: 0.5rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
    }
    .day.today {
      border-color: var(--accent-text);
      box-shadow: 0 0 0 1px var(--accent-text);
    }
    h2 {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0 0.375rem;
      margin-bottom: 0.5rem;
      font-size: 1rem;
    }
    .date {
      font-weight: 400;
      color: var(--text-muted);
    }
    ul {
      display: grid;
      gap: 0.375rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* While dragging: every day that can be dropped on, and the one under the mouse. */
    .day.cdk-drop-list-receiving {
      border-style: dashed;
      border-color: var(--border-strong);
    }
    .day.cdk-drop-list-dragging {
      border-color: var(--accent-text);
      background: var(--inset);
    }
    li:not(.cdk-drag-disabled) {
      cursor: grab;
    }
    /* The copy under the mouse is moved out of the list, so it needs its own style. */
    .cdk-drag-preview {
      list-style: none;
      cursor: grabbing;
      border-radius: var(--radius-small);
      background: var(--surface);
      box-shadow: 0 8px 24px rgb(0 0 0 / 25%);
    }
    .cdk-drag-placeholder {
      opacity: 0.4;
    }
    .none {
      font-size: 0.875rem;
      color: var(--text-muted);
    }
  `,
})
export class DayColumn {
  readonly day = input.required<CalendarDay>();
  readonly marked = output<MarkEvent>();
  /** The id of the session whose pin was switched. */
  readonly pinToggled = output<string>();
  readonly moved = output<MoveEvent>();

  protected drop(event: CdkDragDrop<unknown, unknown, string>): void {
    if (event.container !== event.previousContainer) {
      this.moved.emit({ id: event.item.data, date: this.day().date });
    }
  }
}
