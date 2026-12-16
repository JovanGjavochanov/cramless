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
    .week {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* 7 columns only where each is wide enough for a topic name: at 1024px they were
       about 130px and "Programming" broke in the middle. Narrower screens get a list. */
    @media (min-width: 72rem) {
      .week {
        grid-template-columns: repeat(7, minmax(0, 1fr));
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
