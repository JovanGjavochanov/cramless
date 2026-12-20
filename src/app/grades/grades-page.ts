import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, max, min, required, schema } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../courses/course-store';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import {
  courseStanding,
  gpa,
  GpaMode,
  lowestLetterFor,
  percentToGrade,
  withArticle,
} from './grades';

const targetSchema = schema<{ gpa: number | null }>((value) => {
  const message = 'Enter a GPA from 0 to 4, like 3.5.';
  required(value.gpa, { message });
  min(value.gpa, 0, { message });
  max(value.gpa, 4, { message });
});

/** Every course's grade so far, the term GPA, and what it takes to reach a target GPA. */
@Component({
  selector: 'app-grades-page',
  imports: [RouterLink, DecimalPipe, FormRoot, FormField, FieldErrors],
  template: `
    <h1>Grades</h1>

    @if (rows().length === 0) {
      <p>No courses yet. <a routerLink="/courses">Add your courses</a> to see your grades.</p>
    } @else {
      <div class="scroll">
        <table>
          <caption class="visually-hidden">
            Your courses and their grades
          </caption>
          <thead>
            <tr>
              <th scope="col">Course</th>
              <th scope="col">ECTS</th>
              <th scope="col">Grade</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.id) {
              <tr>
                <th scope="row">
                  <a [routerLink]="['/courses', row.id]">{{ row.code }}</a> {{ row.name }}
                </th>
                <td>{{ row.ects }}</td>
                <td>{{ row.text }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p class="hint">Enter scores on each course's page, under Grading.</p>

      <section aria-labelledby="gpa-title">
        <h2 id="gpa-title">GPA this term</h2>
        @if (finished().length === 0) {
          <p>No course has all its grades yet, so there's no GPA.</p>
        } @else {
          <p>
            From the {{ finished().length }} finished
            {{ finished().length === 1 ? 'course' : 'courses' }}:
            <strong>{{ gpaAverage() | number: '1.2-2' }}</strong> as my.uacs shows it (the plain
            average), or <strong>{{ gpaWeighted() | number: '1.2-2' }}</strong> weighted by credits.
          </p>
        }
      </section>

      <section aria-labelledby="target-title">
        <h2 id="target-title">What do I need for a target GPA?</h2>
        <form class="form" [formRoot]="targetForm">
          <div class="field">
            <label for="target-gpa">Target GPA</label>
            <input
              id="target-gpa"
              type="number"
              step="0.01"
              inputmode="decimal"
              [formField]="targetForm.gpa"
              aria-describedby="target-gpa-errors"
              [attr.aria-invalid]="showErrors(targetForm.gpa())"
            />
            <app-field-errors id="target-gpa-errors" [state]="targetForm.gpa()" />
          </div>
          <fieldset>
            <legend>Count the GPA</legend>
            <label>
              <input
                type="radio"
                name="mode"
                [checked]="mode() === 'average'"
                (change)="mode.set('average')"
              />
              As my.uacs shows it (plain average)
            </label>
            <label>
              <input
                type="radio"
                name="mode"
                [checked]="mode() === 'credit-weighted'"
                (change)="mode.set('credit-weighted')"
              />
              Weighted by credits
            </label>
          </fieldset>
          <div class="actions">
            <button type="submit">Work it out</button>
          </div>
        </form>
        <div role="status">
          @if (answer(); as text) {
            <p>{{ text }}</p>
            @if (openCourses().length > 0) {
              <p>Where the most is still open, so your effort counts most:</p>
              <ol>
                @for (course of openCourses(); track course.id) {
                  <li>{{ course.code }}: {{ course.open }}% of the grade still to come</li>
                }
              </ol>
            }
          }
        </div>
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.25rem;
    }
    h1,
    h2,
    p {
      margin: 0;
    }
    section {
      display: grid;
      gap: 0.75rem;
    }
    .scroll {
      overflow-x: auto; /* the table scrolls on its own on a narrow phone */
    }
    table {
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.375rem 1rem 0.375rem 0;
      text-align: left;
      border-bottom: 1px solid var(--border);
    }
    tbody th {
      font-weight: 400;
    }
    .hint {
      color: var(--text-muted);
    }
    .field {
      max-width: 12rem;
    }
  `,
})
export class GradesPage {
  readonly #courses = inject(CourseStore);

  protected readonly rows = computed(() =>
    this.#courses.courses().map((course) => {
      const standing = courseStanding(course.gradeComponents);
      return { ...course, standing, text: gradeText(course.gradeComponents.length, standing) };
    }),
  );

  /** Courses with every part graded: their letter is final. */
  protected readonly finished = computed(() =>
    this.rows().flatMap((row) =>
      row.standing.final === null
        ? []
        : [{ credits: row.ects, gpa: percentToGrade(row.standing.final).gpa }],
    ),
  );
  protected readonly gpaAverage = computed(() => gpa(this.finished(), 'average'));
  protected readonly gpaWeighted = computed(() => gpa(this.finished(), 'credit-weighted'));

  protected readonly mode = signal<GpaMode>('average');
  readonly #target = signal<{ gpa: number | null }>({ gpa: 3.5 });
  /** The target the answer is for; set on submit, so it doesn't change while typing. */
  readonly #asked = signal<number | null>(null);

  readonly targetForm = form(this.#target, targetSchema, {
    submission: {
      action: async (submitted) => {
        this.#asked.set(submitted().value().gpa);
        return undefined;
      },
      onInvalid: (submitted) => {
        this.#asked.set(null);
        submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
      },
    },
  });

  /** Unfinished courses, those with the most of the grade still open (× credits) first. */
  protected readonly openCourses = computed(() =>
    this.rows()
      .filter((row) => row.standing.final === null)
      .map((row) => ({
        id: row.id,
        code: row.code,
        credits: row.ects,
        // A course without published grading is all still open.
        open: row.gradeComponents.length === 0 ? 100 : row.standing.openWeight,
      }))
      .sort((a, b) => b.open * b.credits - a.open * a.credits),
  );

  protected readonly answer = computed(() => {
    const target = this.#asked();
    if (target === null) {
      return null;
    }
    const credits = this.openCourses().map((c) => c.credits);
    const letter = lowestLetterFor(this.finished(), credits, target, this.mode());
    if (letter === 'reached') {
      return `Your GPA already reaches ${target}.`;
    }
    if (letter === null) {
      return credits.length === 0
        ? `Every course is finished, and the GPA is below ${target}.`
        : `${target} is out of reach: not even an A in every unfinished course would get there.`;
    }
    return `Get at least ${withArticle(letter.letter)} in every unfinished course (${credits.length}) for a GPA of ${target} or more.`;
  });

  protected readonly showErrors = showErrors;
}

function gradeText(parts: number, standing: ReturnType<typeof courseStanding>): string {
  if (parts === 0) {
    return 'Grading not published yet';
  }
  if (standing.final !== null) {
    const grade = percentToGrade(standing.final);
    return `${Math.round(standing.final)}%, ${grade.letter} (final)`;
  }
  if (standing.soFar !== null) {
    return `${Math.round(standing.soFar)}% so far on ${standing.gradedWeight}%, ${percentToGrade(standing.soFar).letter}`;
  }
  return 'Nothing graded yet';
}
