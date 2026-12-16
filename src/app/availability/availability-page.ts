import { Component, inject } from '@angular/core';
import { AvailabilityStore } from './availability-store';
import { BusyDays } from './components/busy-days';
import { DailyLimit } from './components/daily-limit';
import { UniversityDates } from './components/university-dates';
import { WeeklyBlocks } from './components/weekly-blocks';

/** When the user can study each week, the days they can't, and the university's dates. */
@Component({
  selector: 'app-availability-page',
  imports: [WeeklyBlocks, DailyLimit, BusyDays, UniversityDates],
  template: `
    <h1>Availability</h1>
    <p>Tell Cramless when you can study. Your changes are saved as you make them.</p>

    <!-- Problems with the saved data come first, so they're never missed. -->
    @switch (store.loadStatus) {
      @case ('corrupt') {
        <div class="alert" role="alert">
          <p><strong>Your saved availability couldn't be read, so it starts empty.</strong></p>
          <p>A copy of the old data was kept in this browser. The problems were:</p>
          <ul>
            @for (problem of store.loadErrors; track problem) {
              <li>{{ problem }}</li>
            }
          </ul>
        </div>
      }
      @case ('unavailable') {
        <div class="alert" role="alert">
          <p>
            <strong>This browser blocks saving</strong>, for example in a private window. Your
            availability will be gone when you close the tab.
          </p>
        </div>
      }
    }
    @if (store.saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last change couldn't be saved.</strong> The browser's storage may be
          full. It's still shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }

    <app-weekly-blocks />
    <app-daily-limit />
    <app-busy-days />
    <app-university-dates />
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.5rem;
    }
    h1,
    :host > p {
      margin: 0;
    }
    .alert {
      padding: 0.75rem 1rem;
      border: 2px solid var(--danger);
      border-radius: 0.5rem;
    }
    .alert p {
      margin: 0.25rem 0;
    }
  `,
})
export class AvailabilityPage {
  protected readonly store = inject(AvailabilityStore);
}
