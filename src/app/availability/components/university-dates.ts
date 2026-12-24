import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { periodKindLabel } from '../availability-rules';
import { AvailabilityStore } from '../availability-store';

/** The university's holidays, breaks and exam weeks, from the preset. Read-only. */
@Component({
  selector: 'app-university-dates',
  imports: [DatePipe, RouterLink],
  template: `
    <section class="card" aria-labelledby="university-heading">
      <h2 id="university-heading">University dates</h2>
      @if (store.calendar().length === 0) {
        <p>
          No university calendar yet. The preset on the Courses page adds the holidays and exam
          weeks.
        </p>
        <a class="button secondary small" routerLink="/courses">Go to Courses</a>
      } @else {
        <p class="hint">
          From the preset, so you don't have to enter them. Nothing is planned on public holidays;
          breaks, reading week and the exam period are normal days.
        </p>
        <ul class="rows">
          @for (period of store.calendar(); track period.name + period.start) {
            <li>
              <!-- &ngsp;: a real space between the parts, so they're read as separate words. -->
              <span>
                <strong>{{ period.name }}</strong>
                <!-- Left out when it only repeats the name ("Reading week, Reading week"). -->
                @if (kindLabel(period.kind) !== period.name) {
                  &ngsp;<span class="badge">{{ kindLabel(period.kind) }}</span>
                }</span
              >&ngsp;
              <span class="muted">
                {{ period.start | date: 'd MMM y' }}
                @if (period.end !== period.start) {
                  – {{ period.end | date: 'd MMM y' }}
                }
              </span>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class UniversityDates {
  protected readonly store = inject(AvailabilityStore);
  protected readonly kindLabel = periodKindLabel;
}
