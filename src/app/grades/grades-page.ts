import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, max, min, required, schema } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../courses/course-store';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import { Icon } from '../shared/icon';
import {
  CourseStanding,
  courseStanding,
  gpa,
  GpaMode,
  lowestLetterFor,
  percentToGrade,
  wholePercent,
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
  imports: [Icon, RouterLink, DecimalPipe, FormRoot, FormField, FieldErrors],
  template: `
    <h1>Grades</h1>

    @if (rows().length === 0) {
      <p>No courses yet. Add your courses to see your grades.</p>
      <a class="button" routerLink="/courses">Add your courses</a>
    } @else {
      <dl class="stats">
        <div>
          <dt>GPA</dt>
          <dd>
            {{ (gpaAverage() | number: '1.2-2') ?? '–' }}
            <span class="sub">as my.uacs shows it (plain average)</span>
          </dd>
        </div>
        <div>
          <dt>Weighted GPA</dt>
          <dd>
            {{ (gpaWeighted() | number: '1.2-2') ?? '–' }}
            <span class="sub">weighted by credits</span>
          </dd>
        </div>
        <div>
          <dt>ECTS finished</dt>
          <dd>
            {{ totals().finishedEcts }}
            <span class="sub">of {{ totals().ects }} this semester</span>
          </dd>
        </div>
        <div>
          <dt>Quality points</dt>
          <dd>
            {{ totals().points | number: '1.2-2' }}
            <span class="sub">credits × GPA</span>
          </dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>
            {{ finished().length }}
            <span class="sub">of {{ rows().length }} courses</span>
          </dd>
        </div>
      </dl>
      @if (finished().length === 0) {
        <p class="muted">No course has all its grades yet, so there's no GPA.</p>
      }

      <section class="card" aria-labelledby="courses-title">
        <div class="card-head">
          <h2 id="courses-title"><app-icon name="grades" />This semester</h2>
        </div>
        <!-- tabindex: keyboard users can scroll it sideways on a narrow phone. -->
        <div class="scroll" tabindex="0" role="region" aria-labelledby="courses-title">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Course</th>
                <th scope="col" class="number">ECTS</th>
                <th scope="col">Status</th>
                <th scope="col" class="number">Percent</th>
                <th scope="col">Letter</th>
                <th scope="col" class="number">Grade</th>
                <th scope="col" class="number">GPA</th>
                <th scope="col" class="number">QP</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <th scope="row">
                    <a class="name-link" [routerLink]="['/courses', row.id]">{{
                      row.name
                    }}</a>&ngsp;
                    <span class="code">{{ row.code }}</span>
                  </th>
                  <td class="number">{{ row.ects }}</td>
                  <td>{{ row.status }}</td>
                  @if (row.grade; as grade) {
                    <td class="number">{{ row.percent }}%</td>
                    <td>
                      <span class="badge" [class.danger]="grade.letter === 'F'">{{
                        grade.letter
                      }}</span>
                    </td>
                    <td class="number">{{ grade.mk }}</td>
                    <td class="number">{{ grade.gpa | number: '1.2-2' }}</td>
                    <td class="number">
                      {{ row.isFinal ? (row.ects * grade.gpa | number: '1.2-2') : '–' }}
                    </td>
                  } @else {
                    <td class="number">–</td>
                    <td>–</td>
                    <td class="number">–</td>
                    <td class="number">–</td>
                    <td class="number">–</td>
                  }
                </tr>
              }
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Finished courses</th>
                <td class="number">{{ totals().finishedEcts }}</td>
                <td colspan="4"></td>
                <td class="number">{{ (gpaAverage() | number: '1.2-2') ?? '–' }}</td>
                <td class="number">{{ totals().points | number: '1.2-2' }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p class="hint">
          Enter scores on each course's page, under Grading. A grade "so far" counts only the parts
          already graded.
        </p>
      </section>

      <section class="card" aria-labelledby="target-title">
        <h2 id="target-title">Plan for a target GPA</h2>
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
            <legend>GPA type</legend>
            <label class="choice">
              <input
                type="radio"
                name="mode"
                [checked]="mode() === 'average'"
                (change)="mode.set('average')"
              />
              As my.uacs shows it (plain average)
            </label>
            <label class="choice">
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
            <button type="submit">Calculate</button>
          </div>
        </form>
        <div role="status">
          @if (answer(); as text) {
            <p>{{ text }}</p>
            @if (openCourses().length > 0) {
              <p>Your effort counts most in these courses:</p>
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
    .table {
      min-width: 44rem; /* narrower than this it scrolls instead of squeezing */
    }
    tbody .code {
      display: block;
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
      // The final percent once everything is graded; the percent so far until then.
      const { soFar } = standing;
      return {
        ...course,
        standing,
        isFinal: standing.final !== null,
        percent: soFar === null ? null : wholePercent(soFar),
        grade: soFar === null ? null : percentToGrade(soFar),
        status: statusText(course.gradeComponents.length, standing),
      };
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
  /** The bottom row of the table: credits and quality points of the finished courses. */
  protected readonly totals = computed(() => ({
    ects: this.rows().reduce((sum, row) => sum + row.ects, 0),
    finishedEcts: this.finished().reduce((sum, course) => sum + course.credits, 0),
    points: this.finished().reduce((sum, course) => sum + course.credits * course.gpa, 0),
  }));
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
        // A course without grading parts is all still open.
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

function statusText(parts: number, standing: CourseStanding): string {
  if (parts === 0) {
    return 'No grading parts yet';
  }
  if (standing.final !== null) {
    return 'Final';
  }
  return standing.gradedWeight === 0
    ? 'Nothing graded yet'
    : `So far, on ${standing.gradedWeight}%`;
}
