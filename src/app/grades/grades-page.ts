import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../courses/course-store';
import { Icon } from '../shared/icon';
import { GpaPlanner } from './gpa-planner';
import { CourseStanding, courseStanding, gpa, percentToGrade, wholePercent } from './grades';

/** Every course's grade so far, the term GPA, and the plan for a target GPA. */
@Component({
  selector: 'app-grades-page',
  imports: [Icon, RouterLink, DecimalPipe, GpaPlanner],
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
            <span class="sub">of {{ totals().ects }} in total</span>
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

      <section class="card courses" aria-labelledby="courses-title">
        <div class="card-head">
          <h2 id="courses-title"><app-icon name="grades" />Your courses</h2>
        </div>
        <p class="hint scroll-hint">Scroll the table sideways to see all your grades.</p>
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
        <app-gpa-planner />
      </section>
    }
  `,
  styles: `
    .table {
      min-width: 44rem; /* narrower than this it scrolls instead of squeezing */
    }
    /* The hint is only there while the card is narrower than the table. */
    .courses {
      container-type: inline-size;
    }
    @container (min-width: 44rem) {
      .scroll-hint {
        display: none;
      }
    }
    tbody .code {
      display: block;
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
