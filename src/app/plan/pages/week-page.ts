import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvailabilityStore } from '../../availability/availability-store';
import { formatHours } from '../../courses/course-summary';
import { CourseStore } from '../../courses/course-store';
import { addDays } from '../../planner/dates';
import { CalendarDay, MarkEvent } from '../components/day-column';
import { WeekGrid } from '../components/week-grid';
import { PlanStore } from '../plan-store';
import { daysOfWeek, mondayOf, weekFromParam } from '../week';

/** The plan for one week, chosen with ?week=2026-12-14 so every week has its own address. */
@Component({
  selector: 'app-week-page',
  imports: [DatePipe, RouterLink, WeekGrid],
  template: `
    <header class="top">
      <h1>
        Week of {{ monday() | date: 'd MMMM' }}
        <span class="range">{{ monday() | date: 'EEE d MMM' }} – {{ sunday() | date: 'EEE d MMM y' }}</span>
      </h1>
      <nav aria-label="Weeks">
        <a [routerLink]="[]" [queryParams]="{ week: previous() }">← Previous week</a>
        @if (!isThisWeek()) {
          <a [routerLink]="[]" [queryParams]="{ week: null }">This week</a>
        }
        <a [routerLink]="[]" [queryParams]="{ week: next() }">Next week →</a>
      </nav>
    </header>

    @if (plan.saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last mark couldn't be saved.</strong> The browser's storage may be full
          or blocked. It's shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }
    @if (plan.loadProblem) {
      <div class="alert" role="alert">
        <p>
          <strong>Some of your saved data couldn't be read</strong>, so this plan may be missing
          things. The <a routerLink="/courses">Courses</a> and
          <a routerLink="/availability">Availability</a> pages say what went wrong.
        </p>
      </div>
    }

    <!-- Empty states: say what's missing and where to add it, instead of an empty grid. -->
    @if (noCourses()) {
      <p class="note">
        There's nothing to plan yet. <a routerLink="/courses">Add your courses</a> first.
      </p>
    } @else if (noFreeTime()) {
      <p class="note">
        You haven't said when you can study.
        <a routerLink="/availability">Add your free time</a> and the plan fills in.
      </p>
    } @else {
      @if (plan.unplaced().noExamDate.length > 0) {
        <p class="note">
          <strong>Not planned yet, because there's no exam date:</strong>
          {{ plan.unplaced().noExamDate.join(', ') }} ({{ hours(plan.unplaced().noExamDateHours) }}
          of work). Add the date on each <a routerLink="/courses">course's page</a>.
        </p>
      }
      @if (plan.unplaced().outOfTimeHours > 0) {
        <p class="note">
          <strong>{{ hours(plan.unplaced().outOfTimeHours) }} of work didn't fit</strong> before
          its exam or deadline. More <a routerLink="/availability">free time</a> or more hours a
          day would help.
        </p>
      }
      <p>
        @if (isPastWeek() && weekHours() === 0) {
          The plan starts today, {{ plan.today | date: 'EEEE d MMM' }}. Earlier weeks aren't kept
          yet.
        } @else if (weekHours() === 0) {
          Nothing is planned this week.
        } @else {
          {{ hours(weekHours()) }} planned this week.
        }
      </p>
    }

    <!-- Always in the page and never hidden, so screen readers announce it when the
         text changes (a region that appears together with its text may be missed). -->
    <p role="status">{{ announcement() }}</p>

    <app-week-grid [days]="days()" (marked)="mark($event)" />
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      justify-content: space-between;
      gap: 0.5rem 1rem;
    }
    h1,
    p {
      margin: 0;
    }
    .range {
      display: block;
      font-size: 1rem;
      font-weight: 400;
      color: var(--text-muted);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
    }
    nav a {
      padding-block: 0.25rem; /* a taller target than the text alone */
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
  `,
})
export class WeekPage {
  protected readonly plan = inject(PlanStore);
  readonly #courses = inject(CourseStore);
  readonly #availability = inject(AvailabilityStore);

  /** The ?week= query parameter, bound by withComponentInputBinding(). */
  readonly week = input<string>();

  protected readonly monday = computed(() => weekFromParam(this.week(), this.plan.today));
  protected readonly sunday = computed(() => addDays(this.monday(), 6));
  protected readonly previous = computed(() => addDays(this.monday(), -7));
  protected readonly next = computed(() => addDays(this.monday(), 7));
  protected readonly isThisWeek = computed(() => this.monday() === mondayOf(this.plan.today));
  // ISO dates compare correctly as text.
  protected readonly isPastWeek = computed(() => this.sunday() < this.plan.today);

  protected readonly noCourses = computed(() => this.#courses.courses().length === 0);
  protected readonly noFreeTime = computed(() => this.#availability.blocks().length === 0);

  protected readonly days = computed<CalendarDay[]>(() =>
    daysOfWeek(this.monday()).map((date) => ({
      date,
      isToday: date === this.plan.today,
      isPast: date < this.plan.today,
      markable: date <= this.plan.today,
      sessions: this.plan
        .sessionsOn(date)
        .map((session) => ({ session, label: this.plan.label(session.target) })),
    })),
  );

  protected readonly weekHours = computed(
    () =>
      this.days()
        .flatMap((day) => day.sessions)
        .reduce((sum, { session }) => sum + session.minutes, 0) / 60,
  );

  /** "6 hours", "1 hour": the same wording as the course cards. */
  protected readonly hours = formatHours;

  /** What the last mark did, read out by the status region. */
  protected readonly announcement = signal('');

  protected mark({ id, status }: MarkEvent): void {
    const session = this.plan.plan().sessions.find((s) => s.id === id);
    if (session === undefined) {
      return; // the plan changed under the button; nothing to mark
    }
    const title = this.plan.label(session.target).title;
    const notFittingBefore = this.plan.unplaced().outOfTimeHours;

    this.plan.mark(id, status);

    if (status === 'done') {
      this.announcement.set(`Marked "${title}" as done.`);
      return;
    }
    const lost = this.plan.unplaced().outOfTimeHours - notFittingBefore;
    this.announcement.set(
      lost > 0
        ? `Marked "${title}" as missed. ${formatHours(lost)} of it didn't fit before the deadline.`
        : `Marked "${title}" as missed. It's planned again in your free time; nothing else moved.`,
    );
  }
}
