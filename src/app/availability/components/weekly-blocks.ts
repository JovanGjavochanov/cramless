import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { AvailabilityBlock } from '../../core/models';
import { formatHours } from '../../courses/course-summary';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import { blockMinutes, describeBlock, WEEKDAYS, weekdayName } from '../availability-rules';
import { AvailabilityStore } from '../availability-store';
import { blockFormValue, BlockFormValue, blockSchema } from '../forms/availability-forms';

/** The user's weekly free blocks: the list, and a form to add one. */
@Component({
  selector: 'app-weekly-blocks',
  imports: [FormRoot, FormField, FieldErrors],
  template: `
    <section aria-labelledby="blocks-heading">
      <h2 id="blocks-heading" #heading tabindex="-1">Weekly free time</h2>
      <p class="hint">
        When you can study in a normal week, around your classes. The plan only puts study
        sessions inside these blocks.
      </p>

      @if (store.blocks().length === 0) {
        <p>
          No free time added yet. Add at least one block, so the plan has somewhere to put
          your study sessions.
        </p>
      } @else {
        <p>{{ total() }} a week in total.</p>
        <ul class="list">
          @for (block of store.blocks(); track block.id) {
            <li>
              <span>
                <strong>{{ dayName(block.weekday) }}</strong> {{ block.start }}–{{ block.end }}
              </span>
              <button type="button" class="remove" (click)="remove(block)">
                Remove<span class="visually-hidden"> {{ describe(block) }}</span>
              </button>
            </li>
          }
        </ul>
      }

      <form class="form" [formRoot]="blockForm">
        <fieldset>
          <legend>Add a block</legend>
          <div class="row">
            <div class="field">
              <label for="block-day">Day</label>
              <select id="block-day" [formField]="blockForm.weekday">
                @for (day of weekdays; track day) {
                  <option [value]="day">{{ dayName(day) }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="block-start">From</label>
              <input
                id="block-start"
                type="time"
                [formField]="blockForm.start"
                aria-describedby="block-start-errors"
                [attr.aria-invalid]="showErrors(blockForm.start())"
              />
              <app-field-errors id="block-start-errors" [state]="blockForm.start()" />
            </div>
            <div class="field">
              <label for="block-end">Until</label>
              <input
                id="block-end"
                type="time"
                [formField]="blockForm.end"
                aria-describedby="block-end-errors"
                [attr.aria-invalid]="showErrors(blockForm.end())"
              />
              <app-field-errors id="block-end-errors" [state]="blockForm.end()" />
            </div>
          </div>
          <div class="actions">
            <button type="submit">Add block</button>
          </div>
        </fieldset>
      </form>

      <!-- Read out by screen readers after adding or removing; the list changes silently otherwise. -->
      <p role="status" class="status">{{ announcement() }}</p>
    </section>
  `,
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
    /* The three inputs side by side when there's room, stacked on a phone. */
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .row .field {
      flex: 1 1 8rem;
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
      min-height: 1.5em; /* keeps the page from jumping when a message appears */
      margin: 0.5rem 0 0;
    }
  `,
})
export class WeeklyBlocks {
  protected readonly store = inject(AvailabilityStore);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  readonly #model = signal(blockFormValue());

  readonly blockForm = form(
    this.#model,
    blockSchema(() => this.store.blocks()),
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

  /** The last thing that happened, for the status line. */
  readonly announcement = signal('');

  protected readonly weekdays = WEEKDAYS;
  protected readonly dayName = weekdayName;
  protected readonly describe = describeBlock;
  protected readonly showErrors = showErrors;

  /** All free time in a week, e.g. "12.5 hours". */
  protected readonly total = computed(() => {
    const minutes = this.store.blocks().reduce((sum, block) => sum + blockMinutes(block), 0);
    // One decimal is enough: 150 minutes is "2.5 hours", 100 minutes is "1.7 hours".
    return formatHours(Math.round(minutes / 6) / 10);
  });

  protected remove(block: AvailabilityBlock): void {
    this.store.removeBlock(block.id);
    this.announcement.set(`Removed ${describeBlock(block)}.`);
    // The button that had focus is gone, so focus goes back to the section's heading.
    this.heading().nativeElement.focus();
  }

  #add(value: BlockFormValue): void {
    const block = { weekday: value.weekday, start: value.start, end: value.end };
    const result = this.store.addBlock(block);
    if (result.ok) {
      this.announcement.set(`Added ${describeBlock(block)}.`);
      // Keep the day (several blocks on one day are common), clear the times and the errors.
      this.blockForm().reset({ weekday: value.weekday, start: '', end: '' });
    } else {
      this.announcement.set(result.problem); // the form's rules should have caught it already
    }
  }
}
