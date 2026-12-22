import { Component, input, output } from '@angular/core';
import { CalendarDay, DayColumn, MarkEvent } from './day-column';

/** The 7 days of a week: one below the other on a phone, side by side on a wide screen. */
@Component({
  selector: 'app-week-grid',
  imports: [DayColumn],
  template: `
    <ol class="week">
      @for (day of days(); track day.date) {
        <li>
          <app-day-column
            [day]="day"
            (marked)="marked.emit($event)"
            (pinToggled)="pinToggled.emit($event)"
          />
        </li>
      }
    </ol>
  `,
  styles: `
    /* One column on a phone, then as many as fit. */
    .week {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* All 7 days in a row only where each is wide enough for a topic name. */
    @media (min-width: 88rem) {
      .week {
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 0.5rem;
      }
    }
  `,
})
export class WeekGrid {
  readonly days = input.required<CalendarDay[]>();
  /** Passed up from the session cards; the page saves it. */
  readonly marked = output<MarkEvent>();
  readonly pinToggled = output<string>();
}
