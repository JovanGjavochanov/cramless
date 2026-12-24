import { DatePipe } from '@angular/common';
import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvailabilityStore } from '../../availability/availability-store';
import { formatHours } from '../../courses/course-summary';
import { CourseStore } from '../../courses/course-store';
import { addDays } from '../../planner/dates';
import { canMove } from '../../planner/move';
import { downloadFile } from '../../shared/download-file';
import { toCalendarFile } from '../calendar-file';
import { CalendarDay, MarkEvent, MoveEvent } from '../components/day-column';
import { WeekGrid } from '../components/week-grid';
import { PlanStore } from '../plan-store';
import { daysOfWeek, mondayOf, weekFromParam } from '../week';

/** The plan for one week, chosen with ?week=2026-12-14 so every week has its own address. */
@Component({
  selector: 'app-week-page',
  imports: [DatePipe, RouterLink, WeekGrid],
  template: `
    <div class="page-head">
      <h1>
        Week of {{ monday() | date: 'd MMMM' }}
        <span class="range"
          >{{ monday() | date: 'EEE d MMM' }} – {{ sunday() | date: 'EEE d MMM y' }}</span
        >
      </h1>
      <nav aria-label="Weeks">
        <a class="button secondary small" [routerLink]="[]" [queryParams]="{ week: previous() }"
          >← Previous week</a
        >
        @if (!isThisWeek()) {
          <a class="button secondary small" [routerLink]="[]" [queryParams]="{ week: null }"
            >This week</a
          >
        }
        <a class="button secondary small" [routerLink]="[]" [queryParams]="{ week: next() }"
          >Next week →</a
        >
      </nav>
    </div>

    @if (plan.saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last change couldn't be saved.</strong> The browser's storage may be full or
          blocked. It's shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }
    @if (plan.loadProblem) {
      <div class="alert" role="alert">
        <p>
          <strong>Some of your saved data couldn't be read</strong>, so this plan may be missing
          things. These pages say what went wrong:
        </p>
        <div class="actions">
          <a class="button secondary small" routerLink="/courses">Courses</a>
          <a class="button secondary small" routerLink="/availability">Availability</a>
        </div>
      </div>
    }

    <!-- Empty states: say what's missing and where to add it, instead of an empty grid. -->
    @if (noCourses()) {
      <div class="note">
        <p>There's nothing to plan yet. Your courses come first.</p>
        <a class="button secondary small" routerLink="/courses">Add your courses</a>
      </div>
    } @else if (noFreeTime()) {
      <div class="note">
        <p>You haven't said when you can study. Add your free time and the plan fills in.</p>
        <a class="button secondary small" routerLink="/availability">Add your free time</a>
      </div>
    } @else {
      @if (plan.unplaced().noExamDate.length > 0) {
        <div class="note">
          <p>
            <strong>Not planned yet, because there's no exam date:</strong>
            {{ plan.unplaced().noExamDate.join(', ') }} ({{
              hours(plan.unplaced().noExamDateHours)
            }}
            of work). To add the date, open the course and choose Edit course.
          </p>
          <a class="button secondary small" routerLink="/courses">Choose a course</a>
        </div>
      }
      @if (plan.unplaced().outOfTimeHours > 0) {
        <div class="note">
          <p>
            <strong>{{ hours(plan.unplaced().outOfTimeHours) }} of work didn't fit</strong> before
            its exam or deadline. More free time or more hours a day would help.
          </p>
          <ul>
            @for (work of plan.unplaced().outOfTime; track work.id) {
              <li>{{ work.name }}: {{ hours(work.hours) }}</li>
            }
          </ul>
          <a class="button secondary small" routerLink="/availability">Change your free time</a>
        </div>
      }
      <p>
        @if (isPastWeek() && isEmpty()) {
          The plan starts today, {{ plan.today | date: 'EEEE d MMM' }}. Earlier weeks aren't kept
          yet.
        } @else if (weekHours() === 0) {
          Nothing is planned this week.
        } @else {
          {{ hours(weekHours()) }} planned this week.
          @if (canMoveAny()) {
            Drag a session to another day, or use its Move button.
          }
        }
      </p>
    }

    <app-week-grid
      [days]="days()"
      (marked)="mark($event)"
      (pinToggled)="togglePin($event)"
      (moved)="move($event)"
    />

    <!-- What the last action did. It sticks to the bottom of the screen, because on a
         phone the session can be far from both ends of the page. The status line is
         always in the page and never hidden, so screen readers announce it when the
         text changes (a region that appears together with its text may be missed). -->
    <div class="message" [class.empty]="announcement() === ''">
      <p #status role="status" tabindex="-1">{{ announcement() }}</p>
      @if (plan.canUndoMove()) {
        <button type="button" class="secondary small" (click)="undoMove()">Undo move</button>
      }
    </div>

    @if (!noCourses()) {
      <section class="card" aria-labelledby="calendar-heading">
        <h2 id="calendar-heading">Add it to your calendar</h2>
        <p class="muted">
          Download your upcoming sessions and exams for Google Calendar, Outlook or your phone. The
          file is a copy, so download it again if your plan changes.
        </p>
        <button type="button" class="secondary" (click)="downloadCalendar()">
          Download calendar file (.ics)
        </button>
      </section>
    }
  `,
  styles: `
    .range {
      display: block;
      font-size: 1rem;
      font-weight: 400;
      letter-spacing: normal;
      color: var(--text-muted);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .message {
      position: sticky;
      bottom: 0.75rem;
      z-index: 1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      padding: 0.75rem 1rem;
      background: var(--surface);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius);
      box-shadow: 0 4px 16px rgb(0 0 0 / 15%);
    }
    /* Nothing to say yet: no box, and no double gap in the page's grid. */
    .message.empty {
      position: static;
      height: 0;
      margin-top: -1.25rem;
      padding: 0;
      border: 0;
    }
    .card button {
      justify-self: start;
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
      pinnable: date >= this.plan.today,
      sessions: this.plan.sessionsOn(date).map((session) => ({
        session,
        label: this.plan.label(session.target),
        movable: canMove(session, this.plan.today),
      })),
    })),
  );

  readonly #sessions = computed(() => this.days().flatMap((day) => day.sessions));
  protected readonly isEmpty = computed(() => this.#sessions().length === 0);
  protected readonly canMoveAny = computed(() => this.#sessions().some((s) => s.movable));
  /**
   * Done and still to come. Missed sessions, and past ones never marked, don't
   * count: their work is planned again, so it would be counted twice.
   */
  protected readonly weekHours = computed(
    () =>
      this.#sessions()
        .map(({ session }) => session)
        .filter((s) => s.status === 'done' || (s.status === 'planned' && s.date >= this.plan.today))
        .reduce((sum, s) => sum + s.minutes, 0) / 60,
  );

  /** "6 hours", "1 hour": the same wording as the course cards. */
  protected readonly hours = formatHours;

  /** What the last mark did, read out by the status region. */
  protected readonly announcement = signal('');

  protected mark({ id, status }: MarkEvent): void {
    const message = this.plan.markAndDescribe(id, status);
    if (message !== null) {
      this.announcement.set(message);
    }
  }

  private readonly status = viewChild.required<ElementRef<HTMLElement>>('status');

  protected move({ id, date }: MoveEvent): void {
    const message = this.plan.moveAndDescribe(id, date);
    if (message !== null) {
      this.announcement.set(message);
      // The card has gone to another day, maybe in another week, so focus goes to the
      // message, with Undo right after it.
      this.#focusStatus();
    }
  }

  protected undoMove(): void {
    this.plan.undoMove();
    this.announcement.set('Took the move back.');
    this.#focusStatus(); // the Undo button is gone
  }

  /** Without scrolling: the message is already in view, and the week should stay where it is. */
  #focusStatus(): void {
    this.status().nativeElement.focus({ preventScroll: true });
  }

  protected downloadCalendar(): void {
    const events = this.plan.upcomingEvents();
    if (events.length === 0) {
      this.announcement.set('There is nothing to put in a calendar yet.');
      return;
    }
    const name = `cramless-plan-${this.plan.today}.ics`;
    downloadFile(name, toCalendarFile(events, new Date()), 'text/calendar');
    this.announcement.set(`Downloaded ${name}.`);
  }

  protected togglePin(id: string): void {
    const message = this.plan.togglePinAndDescribe(id);
    if (message !== null) {
      this.announcement.set(message);
    }
  }
}
