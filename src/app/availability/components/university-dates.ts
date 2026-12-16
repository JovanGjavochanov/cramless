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
    <section aria-labelledby="university-heading">
      <h2 id="university-heading">University dates</h2>
      @if (store.calendar().length === 0) {
        <p>
          No university calendar yet. Start from the preset on the
          <a routerLink="/courses">Courses page</a> to add the holidays and exam weeks.
        </p>
      } @else {
        <p class="hint">
          From the preset, so you don't have to enter them. Nothing is planned on public holidays;
          breaks, reading week and the exam period are normal days.
        </p>
        <ul class="list">
          @for (period of store.calendar(); track period.name + period.start) {
            <!-- Real " · " text between the parts, so they're read as separate words. -->
            <li>
              <strong>{{ period.name }}</strong> ·
              <!-- Left out when it only repeats the name ("Reading week · Reading week"). -->
              @if (kindLabel(period.kind) !== period.name) {
                <span class="kind">{{ kindLabel(period.kind) }}</span> ·
              }
              {{ period.start | date: 'd MMM y' }}
              @if (period.end !== period.start) {
                – {{ period.end | date: 'd MMM y' }}
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .hint {
      color: var(--text-muted);
    }
    .list {
      display: grid;
      gap: 0.5rem;
      max-width: 32rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .kind {
      color: var(--text-muted);
    }
  `,
})
export class UniversityDates {
  protected readonly store = inject(AvailabilityStore);
  protected readonly kindLabel = periodKindLabel;
}
