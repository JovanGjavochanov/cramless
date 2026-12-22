import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvailabilityStore } from '../availability/availability-store';
import { SessionStatus } from '../core/models';
import { CourseStore } from '../courses/course-store';
import { SessionCard } from '../plan/components/session-card';
import { PlanStore } from '../plan/plan-store';
import { readiness } from '../planner/readiness';
import { countdownText, nextExam } from './next-exam';

/**
 * The start page: what to study today, how long until the next exam, and which
 * courses are at risk. Everything here comes from the stores, which read
 * localStorage synchronously, so there is no loading state to show.
 */
@Component({
  selector: 'app-today-page',
  imports: [DatePipe, RouterLink, SessionCard],
  template: `
    <div>
      <h1>Today</h1>
      <p class="date">{{ plan.today | date: 'EEEE d MMMM y' }}</p>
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
          things. The <a routerLink="/courses">Courses</a> and
          <a routerLink="/availability">Availability</a> pages say what went wrong.
        </p>
      </div>
    }

    @if (noCourses()) {
      <!-- First run: the onboarding offer lives on the Courses page. -->
      <p class="note">
        Welcome to Cramless. Start on the <a routerLink="/courses">Courses page</a>: load the UACS
        5th-semester preset or add your own courses.
      </p>
    } @else {
      <section aria-labelledby="exam-heading">
        <h2 id="exam-heading">Next exam</h2>
        @if (exam(); as exam) {
          <p class="countdown">
            <strong>{{ exam.course.code }} {{ exam.course.name }}</strong>
            {{ countdown(exam.daysLeft) }}
          </p>
          <p class="muted">
            {{ exam.date | date: 'EEEE d MMMM' }} at {{ exam.start }}.
            <a [routerLink]="['/courses', exam.course.id]">See the course</a>
          </p>
        } @else {
          <p>No exam dates yet. Add them on each <a routerLink="/courses">course's page</a>.</p>
        }
      </section>

      <section aria-labelledby="sessions-heading">
        <h2 id="sessions-heading">Today's sessions</h2>
        @if (noFreeTime()) {
          <p>
            You haven't said when you can study.
            <a routerLink="/availability">Add your free time</a> and the plan fills in.
          </p>
        } @else if (sessions().length === 0) {
          <p>Nothing is planned for today. <a routerLink="/week">See the whole week</a>.</p>
        } @else {
          <p class="muted">
            {{ doneCount() }} of {{ sessions().length }} done.
            <a routerLink="/week">See the whole week</a>
          </p>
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

      <section aria-labelledby="risk-heading">
        <h2 id="risk-heading">At risk</h2>
        @if (atRisk().length === 0) {
          <p>No course is at risk.</p>
        } @else {
          <ul class="risk">
            @for (item of atRisk(); track item.id) {
              <li>
                <a [routerLink]="['/courses', item.id]">{{ item.code }} {{ item.name }}</a
                >:
                {{ item.reason }}
              </li>
            }
          </ul>
        }
      </section>
    }

    <!-- Always in the page, so screen readers announce it when the text changes. -->
    <p role="status" class="visually-hidden">{{ announcement() }}</p>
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
    h2 {
      margin-bottom: 0.5rem;
      font-size: 1.25rem;
    }
    .date,
    .muted {
      color: var(--text-muted);
    }
    .countdown {
      font-size: 1.25rem;
    }
    .note {
      padding: 0.5rem 0.75rem;
      border-left: 4px solid var(--accent);
      background: var(--surface);
    }
    .alert {
      padding: 0.75rem 1rem;
      border: 2px solid var(--danger);
      border-radius: 0.5rem;
    }
    /* One column on a phone, side by side when there's room. */
    .sessions {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
      gap: 0.5rem;
      margin: 0.5rem 0 0;
      padding: 0;
      list-style: none;
    }
    .risk {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* The same red edge as a red course card, with the reason in words beside it. */
    .risk li {
      padding: 0.375rem 0.75rem;
      border-left: 8px solid var(--danger);
      background: var(--surface);
    }
    .risk li + li {
      margin-top: 0.375rem;
    }
  `,
})
export class TodayPage {
  protected readonly plan = inject(PlanStore);
  readonly #courses = inject(CourseStore);
  readonly #availability = inject(AvailabilityStore);

  protected readonly noCourses = computed(() => this.#courses.courses().length === 0);
  protected readonly noFreeTime = computed(() => this.#availability.blocks().length === 0);

  protected readonly exam = computed(() => nextExam(this.#courses.courses(), this.plan.today));
  protected readonly countdown = countdownText;

  protected readonly sessions = computed(() =>
    this.plan
      .sessionsOn(this.plan.today)
      .map((session) => ({ session, label: this.plan.label(session.target) })),
  );
  protected readonly doneCount = computed(
    () => this.sessions().filter(({ session }) => session.status === 'done').length,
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

  /** What the last mark did, read out by the status region. */
  protected readonly announcement = signal('');

  protected mark(id: string, status: SessionStatus): void {
    const message = this.plan.markAndDescribe(id, status);
    if (message !== null) {
      this.announcement.set(message);
    }
  }
}
