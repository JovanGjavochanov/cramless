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
  sessions: { session: StudySession; label: SessionLabel }[];
}

/** A mark on one session, passed up from the card to the page. */
export interface MarkEvent {
  id: string;
  status: SessionStatus;
}

/** A day's heading and its sessions, or a line saying there are none. */
@Component({
  selector: 'app-day-column',
  imports: [DatePipe, SessionCard],
  template: `
    <section class="day" [class.today]="day().isToday" [class.past]="day().isPast">
      <!-- aria-current="date" tells screen readers this is today, not only the colour. -->
      <!-- &ngsp; keeps a real space between the spans (Angular drops whitespace-only
           text between elements), so a screen reader says "Monday 7 Dec", not "Monday7 Dec". -->
      <h2 [attr.aria-current]="day().isToday ? 'date' : null">
        <span>{{ day().date | date: 'EEEE' }}</span>&ngsp;<span class="date">{{
          day().date | date: 'd MMM'
        }}</span>
        @if (day().isToday) {
          &ngsp;<span class="badge">Today</span>
        }
      </h2>
      @if (day().sessions.length === 0) {
        <p class="none">{{ day().isPast ? 'Past' : 'Nothing planned' }}</p>
      } @else {
        <ul>
          @for (item of day().sessions; track item.session.id) {
            <li>
              <app-session-card
                [session]="item.session"
                [label]="item.label"
                [markable]="day().markable"
                [pinnable]="day().pinnable"
                (marked)="marked.emit({ id: item.session.id, status: $event })"
                (pinToggled)="pinToggled.emit(item.session.id)"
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
      border: 1px solid var(--border);
      border-radius: 0.5rem;
    }
    .day.today {
      border: 2px solid var(--focus);
    }
    h2 {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0 0.375rem;
      margin: 0 0 0.5rem;
      font-size: 1rem;
    }
    .date {
      font-weight: 400;
      color: var(--text-muted);
    }
    .badge {
      padding: 0 0.375rem;
      border-radius: 0.25rem;
      background: var(--accent);
      color: #ffffff; /* 6.1:1 on the accent */
      font-size: 0.75rem;
      font-weight: 700;
    }
    ul {
      display: grid;
      gap: 0.375rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .none {
      margin: 0;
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
}
