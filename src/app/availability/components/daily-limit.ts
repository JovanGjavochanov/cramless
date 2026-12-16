import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { formatHours } from '../../courses/course-summary';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import { AvailabilityStore } from '../availability-store';
import { dailyLimitSchema } from '../forms/availability-forms';

/** The most hours to study on one day, all courses together (planner v2). */
@Component({
  selector: 'app-daily-limit',
  imports: [FormRoot, FormField, FieldErrors],
  template: `
    <section aria-labelledby="limit-heading">
      <h2 id="limit-heading">Hours a day, all courses together</h2>
      <p class="hint">
        Each course has its own hours a day. This limit is for the whole day, so a free Saturday
        doesn't fill up with eight hours of studying.
      </p>
      <p>
        Now:
        <strong>
          @if (store.dailyLimitHours(); as hours) {
            at most {{ formatHours(hours) }} a day
          } @else {
            no limit
          }
        </strong>
      </p>

      <form class="form" [formRoot]="limitForm">
        <div class="field">
          <label for="daily-limit">Hours a day (leave empty for no limit)</label>
          <input
            id="daily-limit"
            type="number"
            step="0.5"
            inputmode="decimal"
            [formField]="limitForm.hours"
            aria-describedby="daily-limit-errors"
            [attr.aria-invalid]="showErrors(limitForm.hours())"
          />
          <app-field-errors id="daily-limit-errors" [state]="limitForm.hours()" />
        </div>
        <div class="actions">
          <button type="submit">Save limit</button>
        </div>
      </form>

      <p role="status" class="status">{{ announcement() }}</p>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .hint {
      color: var(--text-muted);
    }
    .field {
      max-width: 20rem;
    }
    .status {
      min-height: 1.5em;
      margin: 0.5rem 0 0;
    }
  `,
})
export class DailyLimit {
  protected readonly store = inject(AvailabilityStore);

  /** Starts from the saved limit, so the input shows what's in use. */
  readonly #model = signal({ hours: this.store.dailyLimitHours() });

  readonly limitForm = form(this.#model, dailyLimitSchema, {
    submission: {
      action: async (submitted) => {
        const hours = submitted().value().hours;
        this.store.setDailyLimit(hours);
        this.announcement.set(
          hours === null
            ? 'Removed the daily limit.'
            : `Saved: at most ${formatHours(hours)} a day.`,
        );
        return undefined;
      },
      onInvalid: (submitted) => {
        this.announcement.set('');
        submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
      },
    },
  });

  readonly announcement = signal('');

  protected readonly showErrors = showErrors;
  protected readonly formatHours = formatHours;
}
