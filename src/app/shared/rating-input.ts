import { Component, computed, ElementRef, input, model, output, viewChildren } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { Rating } from '../core/models';

const OPTIONS: readonly Rating[] = [1, 2, 3, 4, 5];

/** Makes radio group names unique when two ratings are on one page. */
let nextId = 0;

/**
 * A 1–5 rating, e.g. "How well do you know it?".
 *
 * Built from native radio buttons in a fieldset, so the browser gives keyboard
 * support for free: Tab enters the group, the arrow keys choose, and screen
 * readers read the legend as the question.
 *
 * `value` is a `model()`: use `[(value)]`, `[value]` + `(valueChange)`, or
 * `[formField]` in a Signal Form (this class implements FormValueControl).
 * `null` means "not rated yet".
 */
@Component({
  selector: 'app-rating-input',
  template: `
    <fieldset class="rating" [attr.aria-describedby]="describedBy() || null">
      <legend>{{ label() }}</legend>
      <div class="options">
        @for (option of options; track option) {
          <label class="option">
            <input
              #radio
              type="radio"
              [name]="groupName()"
              [value]="option"
              [checked]="value() === option"
              (change)="value.set(option)"
              (blur)="touch.emit()"
            />
            <span class="number">{{ option }}</span>
            <!-- The ends of the scale, said out loud with the number: "1, don't know it". -->
            @if (option === 1) {
              <span class="visually-hidden">, {{ lowLabel() }}</span>
            } @else if (option === 5) {
              <span class="visually-hidden">, {{ highLabel() }}</span>
            }
          </label>
        }
      </div>
      <!-- The same words for sighted users; hidden from screen readers, who hear them above. -->
      <p class="ends" aria-hidden="true">
        <span>1 = {{ lowLabel() }}</span>
        <span>5 = {{ highLabel() }}</span>
      </p>
      @if (clearable() && value() !== null) {
        <button type="button" class="clear" (click)="value.set(null)">
          Clear<span class="visually-hidden"> {{ label() }}</span>
        </button>
      }
    </fieldset>
  `,
  styles: `
    .rating {
      margin: 0;
      padding: 0;
      border: none;
    }
    legend {
      padding: 0;
      font-weight: 600;
    }
    .options {
      display: flex;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }
    .option {
      position: relative;
    }
    /* The radio stays in the page (for the keyboard and screen readers) but is
       drawn as the box around the number. */
    .option input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .number {
      display: grid;
      place-items: center;
      width: 2.75rem; /* 44px: a comfortable touch target */
      height: 2.75rem;
      border: 1px solid var(--text-muted);
      border-radius: 0.375rem;
      font-weight: 600;
    }
    /* Selected: filled in and bold, so it isn't shown by colour alone. */
    .option input:checked + .number {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
      font-weight: 800;
    }
    .option input:focus-visible + .number {
      outline: 2px solid var(--focus);
      outline-offset: 2px;
    }
    .ends {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      max-width: 15.5rem; /* the width of the five boxes */
      margin: 0.25rem 0 0;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    .clear {
      justify-self: start; /* inside a .form fieldset (a grid) it would stretch to the full width */
      margin-top: 0.5rem;
      padding: 0.25rem 0.75rem;
      color: var(--text);
      background: transparent;
      border: 1px solid var(--text-muted);
      font-weight: 400;
    }
  `,
})
export class RatingInput implements FormValueControl<Rating | null> {
  /** The chosen number, or null for "not rated yet". */
  readonly value = model<Rating | null>(null);

  /** The question, e.g. "How well do you know it?". */
  readonly label = input.required<string>();
  /** What 1 means, e.g. "don't know it". */
  readonly lowLabel = input.required<string>();
  /** What 5 means, e.g. "know it well". */
  readonly highLabel = input.required<string>();
  /** The id of the element with this rating's error messages, read out with the question. */
  readonly describedBy = input('');
  /** Shows a Clear button, for ratings that may be left empty. */
  readonly clearable = input(false);

  /** Set by [formField] from the form; otherwise a unique one is made up. */
  readonly name = input('');
  /** Tells a Signal Form the user has left the control, so it can show errors. */
  readonly touch = output();

  readonly #fallbackName = `rating-${nextId++}`;
  readonly groupName = computed(() => this.name() || this.#fallbackName);

  protected readonly options = OPTIONS;

  private readonly radios = viewChildren<ElementRef<HTMLInputElement>>('radio');

  /** Called by a Signal Form to focus this field: the chosen option, or the first one. */
  focus(options?: FocusOptions): void {
    const radios = this.radios().map((radio) => radio.nativeElement);
    (radios.find((radio) => radio.checked) ?? radios[0])?.focus(options);
  }
}
