import { Component, computed, input } from '@angular/core';

/** The parts of a Signal Forms field state this component reads. */
export interface ErrorState {
  touched(): boolean;
  invalid(): boolean;
  errors(): readonly { message?: string }[];
}

/**
 * Errors are shown once the user has left the field, or tried to submit
 * (submit marks every field as touched), so nobody is told off while still typing.
 */
export function showErrors(state: ErrorState): boolean {
  return state.touched() && state.invalid();
}

/**
 * A field's error messages. Give it an `id` and point the input's
 * `aria-describedby` at it, so screen readers read the error with the field.
 */
@Component({
  selector: 'app-field-errors',
  template: `
    @if (visible()) {
      <ul class="field-errors">
        @for (message of messages(); track message) {
          <li>{{ message }}</li>
        }
      </ul>
    }
  `,
  styles: `
    .field-errors {
      margin: 0.25rem 0 0;
      padding: 0;
      list-style: none;
      color: var(--danger);
      font-size: 0.9375rem;
    }
  `,
})
export class FieldErrors {
  readonly state = input.required<ErrorState>();

  readonly visible = computed(() => showErrors(this.state()));
  readonly messages = computed(() =>
    this.state()
      .errors()
      .map((error) => error.message ?? 'This value is not valid.'),
  );
}
