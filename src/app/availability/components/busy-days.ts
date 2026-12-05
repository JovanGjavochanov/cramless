import { DatePipe, formatDate } from '@angular/common';
import { Component, ElementRef, inject, LOCALE_ID, signal, viewChild } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { BusyDay } from '../../core/models';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import { AvailabilityStore } from '../availability-store';
import {
  busyDayFormValue,
  busyDayFromForm,
  BusyDayFormValue,
  busyDaySchema,
} from '../forms/availability-forms';

/** One-off days the user can't study: the list, and a form to add one. */
@Component({
  selector: 'app-busy-days',
  imports: [FormRoot, FormField, FieldErrors, DatePipe],
  template: `
    <section aria-labelledby="busy-heading">
      <h2 id="busy-heading" #heading tabindex="-1">Days you can't study</h2>
      <p class="hint">
        A birthday, a trip, a shift at work: on these days the plan leaves you alone, even if
        the day has free blocks.
      </p>

      @if (store.busyDays().length === 0) {
        <p>No busy days added.</p>
      } @else {
        <ul class="list">
          @for (day of store.busyDays(); track day.date) {
            <li>
              <span>
                <strong>{{ day.date | date: 'EEEE d MMMM y' }}</strong>
                @if (day.reason) {
                  · {{ day.reason }}
                }
              </span>
              <button type="button" class="remove" (click)="remove(day)">
                Remove<span class="visually-hidden"> {{ day.date | date: 'd MMMM y' }}</span>
              </button>
            </li>
          }
        </ul>
      }

      <form class="form" [formRoot]="dayForm">
        <fieldset>
          <legend>Add a busy day</legend>
          <div class="row">
            <div class="field">
              <label for="busy-date">Day</label>
              <input
                id="busy-date"
                type="date"
                [formField]="dayForm.date"
                aria-describedby="busy-date-errors"
                [attr.aria-invalid]="showErrors(dayForm.date())"
              />
              <app-field-errors id="busy-date-errors" [state]="dayForm.date()" />
            </div>
            <div class="field">
              <label for="busy-reason">Why (optional)</label>
              <input id="busy-reason" [formField]="dayForm.reason" autocomplete="off" />
            </div>
          </div>
          <div class="actions">
            <button type="submit">Add busy day</button>
          </div>
        </fieldset>
      </form>

      <p role="status" class="status">{{ announcement() }}</p>
    </section>
  `,
  // The same layout as WeeklyBlocks, so the two sections look alike.
  styles: `
    :host {
      display: block;
    }
    h2:focus {
      outline: none;
    }
    .hint {
      color: var(--text-muted);
    }
    .list {
      display: grid;
      gap: 0.5rem;
      max-width: 32rem;
      margin: 0 0 1rem;
      padding: 0;
      list-style: none;
    }
    .list li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .row .field {
      flex: 1 1 10rem;
      align-content: start; /* an error under one field mustn't push the others' inputs down */
    }
    .remove {
      padding: 0.25rem 0.75rem;
      color: var(--text);
      background: transparent;
      border: 1px solid var(--text-muted);
      font-weight: 400;
    }
    .status {
      min-height: 1.5em;
      margin: 0.5rem 0 0;
    }
  `,
})
export class BusyDays {
  protected readonly store = inject(AvailabilityStore);
  readonly #locale = inject(LOCALE_ID);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  readonly #model = signal(busyDayFormValue());

  readonly dayForm = form(
    this.#model,
    busyDaySchema(() => this.store.busyDays()),
    {
      submission: {
        action: async (submitted) => {
          this.#add(submitted().value());
          return undefined;
        },
        onInvalid: (submitted) => {
          this.announcement.set(''); // an old "Added …" would be misleading next to an error
          submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
        },
      },
    },
  );

  readonly announcement = signal('');

  protected readonly showErrors = showErrors;

  protected remove(day: BusyDay): void {
    this.store.removeBusyDay(day.date);
    this.announcement.set(`Removed ${this.#readable(day.date)}.`);
    this.heading().nativeElement.focus(); // the focused button is gone
  }

  /** "20 December 2026", the same format as the list. */
  #readable(date: string): string {
    return formatDate(date, 'd MMMM y', this.#locale);
  }

  #add(value: BusyDayFormValue): void {
    const result = this.store.addBusyDay(busyDayFromForm(value));
    if (result.ok) {
      this.announcement.set(`Added ${this.#readable(value.date)}.`);
      this.dayForm().reset(busyDayFormValue());
    } else {
      this.announcement.set(result.problem);
    }
  }
}
