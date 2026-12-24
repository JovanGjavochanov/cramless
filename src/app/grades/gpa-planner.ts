import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, max, min, required, schema } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import {
  currentSeason,
  difficultyOf,
  finishedCourse,
  planForTarget,
  Season,
  seasonOf,
  unfinishedCourse,
} from './gpa-plan';
import { courseStanding, gpa, GpaMode, percentToGrade } from './grades';

interface PlannerValue {
  gpa: number | null;
  mode: GpaMode;
  /** Which finished courses can have a makeup exam now. */
  makeups: Season | 'none';
}

const plannerSchema = schema<PlannerValue>((value) => {
  const message = 'Enter a GPA from 0 to 4, like 3.5.';
  required(value.gpa, { message });
  min(value.gpa, 0, { message });
  max(value.gpa, 4, { message });
});

/** "Plan for a target GPA": the grades to aim for, makeup exams included. */
@Component({
  selector: 'app-gpa-planner',
  imports: [FormRoot, FormField, FieldErrors, RouterLink, DecimalPipe],
  template: `
    <h2 id="target-title">Plan for a target GPA</h2>
    <form class="form" [formRoot]="plannerForm">
      <div class="field">
        <label for="target-gpa">Target GPA</label>
        <input
          id="target-gpa"
          type="number"
          step="0.01"
          inputmode="decimal"
          [formField]="plannerForm.gpa"
          aria-describedby="target-gpa-errors"
          [attr.aria-invalid]="showErrors(plannerForm.gpa())"
        />
        <app-field-errors id="target-gpa-errors" [state]="plannerForm.gpa()" />
      </div>
      <fieldset>
        <legend>GPA type</legend>
        <label class="choice">
          <input type="radio" value="average" [formField]="plannerForm.mode" />
          As my.uacs shows it (plain average)
        </label>
        <label class="choice">
          <input type="radio" value="credit-weighted" [formField]="plannerForm.mode" />
          Weighted by credits
        </label>
      </fieldset>
      <fieldset>
        <legend>Makeup exams</legend>
        <p class="hint">
          You can raise an old grade with a makeup exam, in the same season as the course.
        </p>
        <label class="choice">
          <input type="radio" value="fall" [formField]="plannerForm.makeups" />
          Fall courses (semesters 1, 3, 5, 7)
        </label>
        <label class="choice">
          <input type="radio" value="spring" [formField]="plannerForm.makeups" />
          Spring courses (semesters 2, 4, 6, 8)
        </label>
        <label class="choice">
          <input type="radio" value="none" [formField]="plannerForm.makeups" />
          No makeup exams
        </label>
      </fieldset>
      <div class="actions">
        <button type="submit">Calculate</button>
      </div>
    </form>

    <p role="status">{{ answer() }}</p>

    @if (plan(); as plan) {
      @if (plan.unfinished.length > 0) {
        <h3>Unfinished courses</h3>
        <ul>
          @for (course of plan.unfinished; track course.id) {
            <li>
              <a class="name-link" [routerLink]="['/courses', course.id]">{{
                course.name
              }}</a>&ngsp; aim for <strong>{{ course.to.letter }}</strong>&ngsp;
              <span class="muted">({{ course.now }})</span>
            </li>
          }
        </ul>
      }
      @if (plan.makeups.length > 0) {
        <h3>Makeup exams</h3>
        <ul>
          @for (course of plan.makeups; track course.id) {
            <li>
              <a class="name-link" [routerLink]="['/courses', course.id]">{{
                course.name
              }}</a>&ngsp; from {{ course.from.letter }} to
              <strong>{{ course.to.letter }}</strong> ({{ course.to.min }}% or more)&ngsp;
              <span
                class="badge"
                [class.danger]="course.difficulty === 'Hard'"
                [class.warn]="course.difficulty === 'Medium'"
                [class.ok]="course.difficulty === 'Easier'"
                >{{ course.difficulty }}</span
              >
            </li>
          }
        </ul>
        <p class="hint">
          Hard means you got a D or an F, medium a C, easier a B or an A. A makeup exam is only
          suggested for at least one whole letter up, and at most two.
        </p>
      }
      @if (plan.withoutSemester > 0) {
        <p class="hint">
          Finished courses without a semester: {{ plan.withoutSemester }}. They're left out of the
          makeup exams. Add the semester with "Edit course" on the course's page.
        </p>
      }
      @if (plan.gpaNow !== null) {
        <p class="muted">
          GPA now: {{ plan.gpaNow | number: '1.2-2' }}. With this plan:
          {{ plan.gpa | number: '1.2-2' }}.
        </p>
      }
    }
  `,
  styles: `
    /* The same spacing as the card this sits in. */
    :host {
      display: grid;
      gap: 0.75rem;
    }
    .field {
      max-width: 12rem;
    }
    ul {
      display: grid;
      gap: 0.5rem;
    }
  `,
})
export class GpaPlanner {
  readonly #courses = inject(CourseStore);

  readonly #model = signal<PlannerValue>({
    gpa: 3.5,
    mode: 'average',
    makeups: currentSeason(inject(TODAY)),
  });
  /** What the plan is for; set on submit, so it doesn't change while typing. */
  readonly #asked = signal<(PlannerValue & { gpa: number }) | null>(null);

  readonly plannerForm = form(this.#model, plannerSchema, {
    submission: {
      action: async (submitted) => {
        const value = submitted().value();
        this.#asked.set(value.gpa === null ? null : { ...value, gpa: value.gpa });
        return undefined;
      },
      onInvalid: (submitted) => {
        this.#asked.set(null);
        submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
      },
    },
  });

  protected readonly plan = computed(() => {
    const asked = this.#asked();
    if (asked === null) {
      return null;
    }
    const rows = this.#courses.courses().map((course) => ({
      ...course,
      standing: courseStanding(course.gradeComponents),
    }));
    const finished = rows.flatMap((row) =>
      row.standing.final === null
        ? []
        : [{ ...row, credits: row.ects, grade: percentToGrade(row.standing.final) }],
    );
    const unfinished = rows.filter((row) => row.standing.final === null);
    const usual = gpa(finished.map(({ grade }) => ({ credits: 1, gpa: grade.gpa })));

    const result = planForTarget(
      // Finished courses first: when the plan has a step to spare, a makeup exam goes first.
      [
        ...finished.map((course) =>
          finishedCourse(
            course,
            course.semester !== undefined && seasonOf(course.semester) === asked.makeups,
          ),
        ),
        ...unfinished.map(({ id, ects, gradeComponents }) =>
          unfinishedCourse({ id, credits: ects, parts: gradeComponents }, usual),
        ),
      ],
      asked.gpa,
      asked.mode,
    );

    const aims = result.aims.map((aim, i) => ({
      ...aim,
      name: [...finished, ...unfinished][i].name,
    }));
    return {
      target: asked.gpa,
      reached: result.reached,
      gpa: result.gpa,
      gpaNow: gpa(
        finished.map(({ credits, grade }) => ({ credits, gpa: grade.gpa })),
        asked.mode,
      ),
      makeups: aims
        .slice(0, finished.length)
        .filter((aim) => aim.to !== aim.from)
        .map((aim) => ({ ...aim, difficulty: difficultyOf(aim.from) })),
      unfinished: aims.slice(finished.length).map((aim, i) => {
        const { soFar } = unfinished[i].standing;
        return {
          ...aim,
          now: soFar === null ? 'nothing graded yet' : `${percentToGrade(soFar).letter} so far`,
        };
      }),
      withoutSemester:
        asked.makeups === 'none'
          ? 0
          : finished.filter((course) => course.semester === undefined).length,
    };
  });

  /** The result in one sentence; read out when it changes. */
  protected readonly answer = computed(() => {
    const plan = this.plan();
    if (plan === null) {
      return '';
    }
    if (!plan.reached) {
      // Rounded down, so it never shows the target itself as out of reach.
      const best = (Math.floor(plan.gpa * 100 + 1e-6) / 100).toFixed(2);
      return `${plan.target} is out of reach for now. The most you can realistically get is ${best}.`;
    }
    if (plan.unfinished.length === 0 && plan.makeups.length === 0) {
      return `Your GPA already reaches ${plan.target}.`;
    }
    return plan.makeups.length === 0
      ? `You can reach ${plan.target} without a makeup exam.`
      : `You can reach ${plan.target} with ${plan.makeups.length} makeup ${plan.makeups.length === 1 ? 'exam' : 'exams'}.`;
  });

  protected readonly showErrors = showErrors;
}
