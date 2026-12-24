import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { SEMESTERS } from '../../core/limits';
import { ProjectStore } from '../../projects/project-store';
import { ConfirmDelete } from '../../shared/confirm-delete';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import { TimetableStore } from '../../timetable/timetable-store';
import { CourseStore } from '../course-store';
import {
  courseFormValue,
  courseFromForm,
  CourseFormValue,
  courseSchema,
} from '../forms/course-form';

/** Adds a course (/courses/new) or edits one (/courses/:id/edit). */
@Component({
  selector: 'app-course-form-page',
  imports: [FormRoot, FormField, FieldErrors, RouterLink, ConfirmDelete],
  template: `
    @if (id() && !existing()) {
      <h1>Course not found</h1>
      <p>There's no course with this address, so there's nothing to edit.</p>
      <a class="button" routerLink="/courses">Back to your courses</a>
    } @else {
      <h1>{{ existing() ? 'Edit ' + existing()?.name : 'Add a course' }}</h1>

      <!-- formRoot: turns off the browser's own popups and runs our submit on Enter or the button. -->
      <form class="form card" [formRoot]="courseForm">
        <div class="field">
          <label for="course-code">Course code</label>
          <input
            id="course-code"
            [formField]="courseForm.code"
            autocomplete="off"
            aria-describedby="course-code-errors"
            [attr.aria-invalid]="showErrors(courseForm.code())"
          />
          <app-field-errors id="course-code-errors" [state]="courseForm.code()" />
        </div>

        <div class="field">
          <label for="course-name">Name</label>
          <input
            id="course-name"
            [formField]="courseForm.name"
            autocomplete="off"
            aria-describedby="course-name-errors"
            [attr.aria-invalid]="showErrors(courseForm.name())"
          />
          <app-field-errors id="course-name-errors" [state]="courseForm.name()" />
        </div>

        <div class="field">
          <label for="course-ects">ECTS credits</label>
          <input
            id="course-ects"
            type="number"
            step="1"
            [formField]="courseForm.ects"
            aria-describedby="course-ects-errors"
            [attr.aria-invalid]="showErrors(courseForm.ects())"
          />
          <app-field-errors id="course-ects-errors" [state]="courseForm.ects()" />
        </div>

        <div class="field">
          <label for="course-semester">Semester (optional)</label>
          <p class="hint" id="course-semester-hint">
            Which semester of your studies the course is in. The GPA plan uses it for makeup exams.
          </p>
          <select
            id="course-semester"
            [formField]="courseForm.semester"
            aria-describedby="course-semester-hint"
          >
            <option value="">Not set</option>
            @for (semester of semesters; track semester) {
              <option [value]="semester">{{ semester }}</option>
            }
          </select>
        </div>

        <div class="field">
          <label for="course-pace">Study hours a day</label>
          <p class="hint" id="course-pace-hint">
            The most time the plan gives this course in one day. 2 to 4 is a good range.
          </p>
          <input
            id="course-pace"
            type="number"
            step="0.5"
            [formField]="courseForm.hoursPerDay"
            aria-describedby="course-pace-hint course-pace-errors"
            [attr.aria-invalid]="showErrors(courseForm.hoursPerDay())"
          />
          <app-field-errors id="course-pace-errors" [state]="courseForm.hoursPerDay()" />
        </div>

        <fieldset>
          <legend>Exam (optional)</legend>
          <p class="hint">Leave both empty if the date isn't announced yet.</p>
          <div class="field">
            <label for="course-exam-date">Date</label>
            <input
              id="course-exam-date"
              type="date"
              [formField]="courseForm.examDate"
              aria-describedby="course-exam-date-errors"
              [attr.aria-invalid]="showErrors(courseForm.examDate())"
            />
            <app-field-errors id="course-exam-date-errors" [state]="courseForm.examDate()" />
          </div>
          <div class="field">
            <label for="course-exam-start">Start time</label>
            <input
              id="course-exam-start"
              type="time"
              [formField]="courseForm.examStart"
              aria-describedby="course-exam-start-errors"
              [attr.aria-invalid]="showErrors(courseForm.examStart())"
            />
            <app-field-errors id="course-exam-start-errors" [state]="courseForm.examStart()" />
          </div>
        </fieldset>

        <div class="actions">
          <button type="submit">{{ existing() ? 'Save changes' : 'Add course' }}</button>
          <a class="button secondary" [routerLink]="cancelLink()">Cancel</a>
        </div>
      </form>

      @if (existing()) {
        <app-confirm-delete
          label="Delete this course"
          [question]="deleteQuestion()"
          (confirmed)="remove()"
        />
      }
    }
  `,
})
export class CourseFormPage {
  readonly #store = inject(CourseStore);
  readonly #projects = inject(ProjectStore);
  readonly #timetable = inject(TimetableStore);
  readonly #router = inject(Router);

  /** The `:id` when editing; undefined on /courses/new. */
  readonly id = input<string>();

  readonly existing = computed(() => {
    const id = this.id();
    return id === undefined ? undefined : this.#store.byId(id);
  });

  /**
   * The form's values. A linkedSignal is writable (the form changes it) but
   * starts again from the course whenever `existing` changes. A plain signal
   * couldn't be used: `id` isn't set yet when the class is constructed.
   */
  readonly #model = linkedSignal(() => courseFormValue(this.existing()));

  /** Every course's code except the one being edited, for the "code taken" rule. */
  readonly #otherCodes = computed(() =>
    this.#store
      .courses()
      .filter((course) => course.id !== this.id())
      .map((course) => course.code),
  );

  readonly courseForm = form(this.#model, courseSchema(this.#otherCodes), {
    submission: {
      action: async (submitted) => {
        this.#save(submitted().value());
        return undefined; // no errors from saving
      },
      // Move focus to the first field with an error, so keyboard users land on it.
      onInvalid: (submitted) => submitted().errorSummary()[0]?.fieldTree().focusBoundControl(),
    },
  });

  readonly cancelLink = computed(() => (this.id() ? ['/courses', this.id()] : ['/courses']));

  protected readonly semesters = SEMESTERS;
  protected readonly showErrors = showErrors;

  protected readonly deleteQuestion = computed(
    () =>
      `Delete ${this.existing()?.code} ${this.existing()?.name}? Its topics, grades, projects and classes are deleted too. This can't be undone.`,
  );

  /** Deletes the course with its projects and classes. The planner drops the sessions of anything gone. */
  protected remove(): void {
    const existing = this.existing();
    if (existing) {
      this.#projects.removeForCourse(existing.id);
      this.#timetable.removeForCourse(existing.id);
      this.#store.remove(existing.id);
      void this.#router.navigate(['/courses']);
    }
  }

  #save(value: CourseFormValue): void {
    const existing = this.existing();
    if (existing) {
      this.#store.update(existing.id, courseFromForm(value, existing));
      void this.#router.navigate(['/courses', existing.id]);
    } else {
      const id = this.#store.add(courseFromForm(value));
      void this.#router.navigate(['/courses', id]);
    }
  }
}
