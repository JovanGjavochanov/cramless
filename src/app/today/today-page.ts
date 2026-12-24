import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvailabilityStore } from '../availability/availability-store';
import { SessionStatus } from '../core/models';
import { CourseScores } from '../courses/components/course-scores';
import { CourseStore } from '../courses/course-store';
import { formatHours } from '../courses/course-summary';
import { ProgressChart } from '../plan/components/progress-chart';
import { SessionCard } from '../plan/components/session-card';
import { PlanStore } from '../plan/plan-store';
import { weekdayOf } from '../planner/dates';
import { readiness } from '../planner/readiness';
import { Icon } from '../shared/icon';
import { ClassList } from '../timetable/components/class-list';
import { TimetableStore } from '../timetable/timetable-store';
import { countdownText, nextExam } from './next-exam';

/**
 * The start page: what to study today, the next exam, today's classes,
 * the courses and projects at risk, the hours per course, and every course's scores. Everything here
 * comes from the stores, which read localStorage synchronously, so there is no loading state to show.
 */
@Component({
  selector: 'app-today-page',
  imports: [ClassList, CourseScores, DatePipe, Icon, ProgressChart, RouterLink, SessionCard],
  template: `
    <div class="page-head">
      <h1>Today</h1>
      <p class="badge date">{{ plan.today | date: 'EEEE d MMMM y' }}</p>
    </div>

    @if (plan.saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last mark couldn't be saved.</strong> The browser's storage may be full or
          blocked. It's shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }
    @if (plan.loadProblem) {
      <div class="alert" role="alert">
        <p>
          <strong>Some of your saved data couldn't be read</strong>, so this page may be missing
          things. These pages say what went wrong:
        </p>
        <div class="actions">
          <a class="button secondary small" routerLink="/courses">Courses</a>
          <a class="button secondary small" routerLink="/availability">Availability</a>
        </div>
      </div>
    }

    @if (noCourses()) {
      <!-- First run: the onboarding offer lives on the Courses page. -->
      <div class="card welcome">
        <h2>Welcome to Cramless</h2>
        <p>
          Turn your courses, exam dates and free time into a day-by-day study plan. Start with the
          UACS 5th-semester preset, or add your own courses.
        </p>
        <a class="button" routerLink="/courses">Add your courses</a>
      </div>
    } @else {
      <div class="columns">
        <div class="side">
          <section class="card" aria-labelledby="sessions-heading">
            <div class="card-head">
              <h2 id="sessions-heading"><app-icon name="target" />Today's sessions</h2>
              <a class="button secondary small" routerLink="/week">See the whole week</a>
            </div>
            @if (noFreeTime()) {
              <p>You haven't said when you can study. Add your free time and the plan fills in.</p>
              <a class="button" routerLink="/availability">Add your free time</a>
            } @else if (sessions().length === 0) {
              <p>Nothing is planned for today.</p>
            } @else {
              <p class="muted">{{ doneCount() }} of {{ sessions().length }} done.</p>
              <!-- Decoration: the line above says the same in words. -->
              <div class="bar" aria-hidden="true">
                <span [style.width.%]="(doneCount() / sessions().length) * 100"></span>
              </div>
              <ul class="sessions">
                @for (item of sessions(); track item.session.id) {
                  <li>
                    <app-session-card
                      [session]="item.session"
                      [label]="item.label"
                      [markable]="true"
                      (marked)="mark(item.session.id, $event)"
                    />
                  </li>
                }
              </ul>
            }
          </section>

          <section class="card" aria-labelledby="progress-heading">
            <div class="card-head">
              <h2 id="progress-heading"><app-icon name="chart" />Hours per course</h2>
            </div>
            @if (plan.progress().length === 0) {
              <p class="muted">No work to show. Add topics to your courses first.</p>
            } @else {
              <app-progress-chart [rows]="plan.progress()" />
              @if (hasUnplaced()) {
                <p class="hint">
                  Work has no place yet when its course has no exam date, or when there isn't enough
                  free time before its exam or deadline.
                </p>
              }
            }
          </section>
        </div>

        <div class="side">
          <section class="card" aria-labelledby="exam-heading">
            <div class="card-head">
              <h2 id="exam-heading"><app-icon name="grades" />Next exam</h2>
            </div>
            @if (exam(); as exam) {
              <div>
                <span class="code">{{ exam.course.code }}</span>
                &ngsp;<a class="exam name-link" [routerLink]="['/courses', exam.course.id]">{{
                  exam.course.name
                }}</a>
                &ngsp;<strong class="countdown">{{ countdown(exam.daysLeft) }}</strong>
              </div>
              <p class="muted">{{ exam.date | date: 'EEEE d MMMM' }} at {{ exam.start }}.</p>
            } @else {
              <p>No exam dates yet. You add them on each course's page.</p>
              <a class="button secondary small" routerLink="/courses">Choose a course</a>
            }
          </section>

          <section class="card" aria-labelledby="classes-heading">
            <div class="card-head">
              <h2 id="classes-heading"><app-icon name="timetable" />Classes today</h2>
              <a class="button secondary small" routerLink="/timetable">See the timetable</a>
            </div>
            @if (classes().length === 0) {
              <p class="muted">No classes today.</p>
            } @else {
              <app-class-list [classes]="classes()" />
            }
          </section>

          <section class="card" aria-labelledby="risk-heading">
            <div class="card-head">
              <h2 id="risk-heading"><app-icon name="alert" />At risk</h2>
              @if (riskCount() > 0) {
                <span class="badge danger">{{ riskCount() }}</span>
              }
            </div>
            @if (riskCount() === 0) {
              <p class="muted">No course or project is at risk.</p>
            } @else {
              <ul class="rows">
                @for (item of atRisk(); track item.id) {
                  <li class="link-card">
                    <div>
                      <p class="code">{{ item.code }}</p>
                      <a class="name-link" [routerLink]="['/courses', item.id]">{{ item.name }}</a>
                      <p class="muted">{{ item.reason }}</p>
                    </div>
                  </li>
                }
                @for (item of projectsAtRisk(); track item.project.id) {
                  <li class="link-card">
                    <div>
                      <p class="code">{{ item.course }} · Project</p>
                      <a class="name-link" [routerLink]="['/courses', item.project.courseId]">{{
                        item.project.title
                      }}</a>
                      <p class="muted">
                        @if (item.kind === 'overdue') {
                          Overdue: it was due {{ item.project.deadline | date: 'EEEE d MMMM' }}. If
                          it's finished, edit it and choose Confident.
                        } @else {
                          {{ hours(item.hours) }} of work
                          {{ item.hours === 1 ? "doesn't" : "don't" }} fit before the deadline.
                        }
                      </p>
                    </div>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      </div>

      <section class="semester" aria-labelledby="courses-heading">
        <div class="card-head">
          <h2 id="courses-heading"><app-icon name="courses" />Courses this semester</h2>
          <a class="button secondary small" routerLink="/grades">See your grades</a>
        </div>
        <ul class="card-grid">
          @for (course of courses(); track course.id) {
            <li><app-course-scores [course]="course" /></li>
          }
        </ul>
      </section>
    }

    <!-- Always in the page, so screen readers announce it when the text changes. -->
    <p role="status" class="visually-hidden">{{ announcement() }}</p>
  `,
  styles: `
    .date {
      padding: 0.375rem 0.75rem;
      font-size: 0.9375rem;
    }
    .welcome {
      justify-items: start;
      max-width: 40rem;
    }
    .columns,
    .side,
    .semester {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      gap: 1rem;
    }
    /* Sessions beside the rest where there's room for both. */
    @media (min-width: 52rem) {
      .columns {
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
        align-items: start;
      }
    }
    .bar {
      height: 0.375rem;
      overflow: hidden;
      background: var(--neutral-soft);
      border-radius: 1rem;
    }
    .bar span {
      display: block;
      height: 100%;
      background: var(--accent-text);
    }
    .sessions {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .exam {
      display: block;
    }
    .countdown {
      display: block;
      margin-top: 0.25rem;
      font-size: 1.75rem;
      line-height: 1.2;
      color: var(--accent-text);
    }
  `,
})
export class TodayPage {
  protected readonly plan = inject(PlanStore);
  readonly #courses = inject(CourseStore);
  readonly #availability = inject(AvailabilityStore);
  readonly #timetable = inject(TimetableStore);

  protected readonly courses = this.#courses.courses;
  protected readonly noCourses = computed(() => this.courses().length === 0);
  protected readonly noFreeTime = computed(() => this.#availability.blocks().length === 0);

  protected readonly exam = computed(() => nextExam(this.#courses.courses(), this.plan.today));
  protected readonly countdown = countdownText;

  protected readonly classes = computed(() =>
    this.#timetable.classesOn(weekdayOf(this.plan.today)),
  );

  protected readonly sessions = computed(() =>
    this.plan
      .sessionsOn(this.plan.today)
      .map((session) => ({ session, label: this.plan.label(session.target) })),
  );
  protected readonly doneCount = computed(
    () => this.sessions().filter(({ session }) => session.status === 'done').length,
  );

  protected readonly hasUnplaced = computed(() =>
    this.plan.progress().some((row) => row.unplaced > 0),
  );

  /** The red courses, with the reason readiness gives, in the order of the course list. */
  protected readonly atRisk = computed(() =>
    this.#courses
      .courses()
      .map((course) => ({ course, result: readiness(course, this.plan.plan(), this.plan.today) }))
      .filter(({ result }) => result.level === 'red')
      .map(({ course, result }) => ({
        id: course.id,
        code: course.code,
        name: course.name,
        reason: result.reason,
      })),
  );

  /** The projects that are overdue or don't fit, with their course's code. */
  protected readonly projectsAtRisk = computed(() =>
    this.plan.projectProblems().map((problem) => ({
      ...problem,
      course: this.plan.label({ kind: 'project', projectId: problem.project.id }).course,
    })),
  );
  protected readonly riskCount = computed(
    () => this.atRisk().length + this.projectsAtRisk().length,
  );
  protected readonly hours = formatHours;

  /** What the last mark did, read out by the status region. */
  protected readonly announcement = signal('');

  protected mark(id: string, status: SessionStatus): void {
    const message = this.plan.markAndDescribe(id, status);
    if (message !== null) {
      this.announcement.set(message);
    }
  }
}
