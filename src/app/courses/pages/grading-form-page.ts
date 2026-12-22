import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import { CourseStore } from '../course-store';
import {
  gradingFormValue,
  gradingFromForm,
  GradingFormValue,
  gradingSchema,
  newPart,
  weightSum,
} from '../forms/grading-form';

/** Adds, changes and removes a course's grading parts (/courses/:id/grading). */
@Component({
  selector: 'app-grading-form-page',
  imports: [FormRoot, FormField, FieldErrors, RouterLink],
  template: `
    @if (course(); as course) {
      <h1>Grading parts</h1>
      <p>{{ course.code }} {{ course.name }}</p>

      <form class="form" [formRoot]="gradingForm">
        <p class="hint">
          What the final grade is made of, from the syllabus. Scores you've entered stay with their
          part; removing a part removes its score.
        </p>

        @for (part of gradingForm.parts; track part; let i = $index) {
          <fieldset>
            <legend>Part {{ i + 1 }}</legend>
            <div class="row">
              <div class="field name">
                <label [for]="'part-name-' + i">Name</label>
                <input
                  [id]="'part-name-' + i"
                  [formField]="part.name"
                  autocomplete="off"
                  [attr.aria-describedby]="'part-name-' + i + '-errors'"
                  [attr.aria-invalid]="showErrors(part.name())"
                />
                <app-field-errors [id]="'part-name-' + i + '-errors'" [state]="part.name()" />
              </div>
              <div class="field weight">
                <label [for]="'part-weight-' + i">Weight (%)</label>
                <input
                  [id]="'part-weight-' + i"
                  type="number"
                  step="any"
                  [formField]="part.weight"
                  [attr.aria-describedby]="'part-weight-' + i + '-errors'"
                  [attr.aria-invalid]="showErrors(part.weight())"
                />
                <app-field-errors [id]="'part-weight-' + i + '-errors'" [state]="part.weight()" />
              </div>
            </div>
            <button type="button" class="quiet" (click)="removePart(i)">
              Remove<span class="visually-hidden"> part {{ i + 1 }}</span>
            </button>
          </fieldset>
        }

        <div>
          <button #add type="button" class="quiet" (click)="addPart()">Add a part</button>
        </div>

        <!-- Says the total as it changes, so it isn't a surprise on saving. -->
        <p role="status" class="total">Total: {{ total() }}% of 100%</p>
        <app-field-errors [state]="gradingForm.parts()" />

        <div class="actions">
          <button type="submit">Save grading parts</button>
          <a [routerLink]="['/courses', id()]">Cancel</a>
        </div>
      </form>
    } @else {
      <h1>Course not found</h1>
      <p>There's no course with this address.</p>
      <a routerLink="/courses">Back to your courses</a>
    }
  `,
  styles: `
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1rem;
    }
    .field {
      align-content: start;
    }
    .name {
      flex: 3 1 10rem;
    }
    .weight {
      flex: 1 1 6rem;
    }
    .quiet {
      justify-self: start;
      padding: 0.25rem 0.75rem;
      color: var(--text);
      background: transparent;
      border: 1px solid var(--text-muted);
      font-weight: 400;
    }
    .total {
      margin: 0;
    }
  `,
})
export class GradingFormPage {
  readonly #store = inject(CourseStore);
  readonly #router = inject(Router);
  readonly #injector = inject(Injector);
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The course's `:id`. */
  readonly id = input.required<string>();

  readonly course = computed(() => this.#store.byId(this.id()));

  // See CourseFormPage for why this is a linkedSignal.
  readonly #model = linkedSignal<GradingFormValue>(() =>
    gradingFormValue(this.course()?.gradeComponents ?? []),
  );
  protected readonly total = computed(() => weightSum(this.#model().parts));

  readonly gradingForm = form(this.#model, gradingSchema, {
    submission: {
      action: async (submitted) => {
        const parts = gradingFromForm(submitted().value(), this.course()?.gradeComponents ?? []);
        this.#store.update(this.id(), { gradeComponents: parts });
        void this.#router.navigate(['/courses', this.id()]);
        return undefined;
      },
      onInvalid: (submitted) => submitted().errorSummary()[0]?.fieldTree().focusBoundControl(),
    },
  });

  private readonly add = viewChild<ElementRef<HTMLButtonElement>>('add');
  protected readonly showErrors = showErrors;

  protected addPart(): void {
    this.#model.update(({ parts }) => ({ parts: [...parts, newPart()] }));
    const last = this.#model().parts.length - 1;
    this.#afterRender(() =>
      this.#host.nativeElement.querySelector<HTMLInputElement>(`#part-name-${last}`)?.focus(),
    );
  }

  protected removePart(index: number): void {
    this.#model.update(({ parts }) => ({ parts: parts.filter((_, i) => i !== index) }));
    // The pressed button is gone, so the focus goes to one that's always there.
    this.#afterRender(() => this.add()?.nativeElement.focus());
  }

  #afterRender(action: () => void): void {
    afterNextRender(action, { injector: this.#injector });
  }
}
