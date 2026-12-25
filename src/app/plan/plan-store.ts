// The study plan, for every page that shows it.
//
// Until the user marks, pins or moves a session, the plan is computed fresh from the courses,
// projects and availability. Any of the three saves the whole plan with the change,
// and from then on the planner gets the saved sessions back: they stay where
// they are while they're still possible (planner rule 13), and only work that
// isn't covered (a missed session's, or a new course's) is planned around them.
// That's what keeps a missed session from moving every other day.
import { formatDate } from '@angular/common';
import { computed, inject, InjectionToken, LOCALE_ID, Service, signal } from '@angular/core';
import { AvailabilityStore } from '../availability/availability-store';
import { IsoDate, SessionStatus, SessionTarget, StudySession } from '../core/models';
import { StorageService } from '../core/storage';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { formatHours } from '../courses/course-summary';
import { parseSessions } from '../data/parse-preset';
import { deadlineOf, MovePlace, movePlaces, moveSession } from '../planner/move';
import { buildPlan } from '../planner/plan';
import { PlanInput } from '../planner/plan-types';
import { timeAfter } from '../planner/dates';
import { ProjectStore } from '../projects/project-store';
import { CalendarEvent } from './calendar-file';
import { courseProgress } from './course-progress';
import { projectProblems } from './project-problems';
import { SessionLabel, sessionLabel } from './session-label';

const STORAGE_KEY = 'plan';

/**
 * How many study days before each exam get a review session (planner rule 12).
 * A token, so the tests of marking and re-planning can turn reviews off and
 * keep their small plans readable; the app always uses the default.
 */
export const REVIEW_DAYS = new InjectionToken<number>('REVIEW_DAYS', { factory: () => 2 });

/** Work the planner couldn't place, added up for a warning. */
export interface UnplacedSummary {
  /** Codes of the courses without an exam date, which aren't planned at all. */
  noExamDate: string[];
  noExamDateHours: number;
  /** Work that didn't fit before its exam or deadline. */
  outOfTimeHours: number;
  /** The same hours split up: one entry for each course's topics, and one for each project. */
  outOfTime: { id: string; name: string; hours: number }[];
}

@Service()
export class PlanStore {
  readonly #courses = inject(CourseStore);
  readonly #projects = inject(ProjectStore);
  readonly #availability = inject(AvailabilityStore);
  readonly #storage = inject(StorageService);
  readonly #reviewDays = inject(REVIEW_DAYS);
  readonly #locale = inject(LOCALE_ID);

  readonly today = inject(TODAY);

  readonly #saved = this.#storage.read(STORAGE_KEY, parseSessions);
  /** The saved plan; empty until the first session is marked. */
  readonly #sessions = signal<StudySession[]>(this.#saved.status === 'ok' ? this.#saved.value : []);
  readonly #saveFailed = signal(false);

  /**
   * True when some saved data couldn't be read, so the plan was built without
   * it. The page warns instead of showing a plan that's quietly missing things.
   */
  readonly loadProblem = [
    this.#courses.loadStatus,
    this.#projects.loadStatus,
    this.#availability.loadStatus,
    this.#saved.status,
  ].includes('corrupt');

  /** True when the last mark couldn't be saved, so the page can warn. */
  readonly saveFailed = this.#saveFailed.asReadonly();

  readonly #input = computed<PlanInput>(() => ({
    courses: this.#courses.courses(),
    projects: this.#projects.projects(),
    availability: {
      blocks: this.#availability.blocks(),
      busyDays: this.#availability.busyDays(),
      calendar: this.#availability.calendar(),
      dailyLimitHours: this.#availability.dailyLimitHours() ?? undefined,
    },
    reviewDays: this.#reviewDays,
  }));

  readonly plan = computed(() => buildPlan(this.#input(), this.today, this.#sessions()));

  /** The last mark and the plan before it, so Undo can put everything back. Not saved. */
  #lastMark: { id: string; before: StudySession[] } | null = null;

  /**
   * Marks a session done or missed, or takes the mark back ("planned"). The whole
   * current plan is saved with the mark, so the next plan keeps every other
   * session where it is.
   */
  mark(id: string, status: SessionStatus): void {
    if (status === 'planned' && this.#lastMark?.id === id) {
      // The plan from before the mark, so the missed work isn't planned twice.
      this.replaceSessions(this.#lastMark.before);
      return;
    }
    // An older mark is only taken off; the planner fits the rest around the session.
    const before = this.plan().sessions;
    this.#saveWith(id, (s) => ({ ...s, status }));
    this.#lastMark = status === 'planned' ? null : { id, before };
  }

  /**
   * Pins a session to its time, or unpins it. Saved like a mark, so the session
   * stays where it is; a pinned one also stays when its work is no longer to do.
   */
  togglePin(id: string): void {
    this.#saveWith(id, (s) => ({ ...s, pinned: !s.pinned }));
  }

  /** Pins or unpins, and says what happened for the page's status region. Null if it's gone. */
  togglePinAndDescribe(id: string): string | null {
    const session = this.plan().sessions.find((s) => s.id === id);
    if (session === undefined) {
      return null;
    }
    this.togglePin(id);
    const title = this.label(session.target).title;
    return session.pinned
      ? `Unpinned "${title}". It may move when the plan changes.`
      : `Pinned "${title}" to ${formatDate(session.date, 'EEEE d MMMM', this.#locale)} at ${session.start}.`;
  }

  /** The plan before the last move, until something else changes the plan. Not saved. */
  readonly #beforeMove = signal<StudySession[] | null>(null);
  readonly canUndoMove = computed(() => this.#beforeMove() !== null);

  /** The days a session can move to, with the time it would get on each. */
  movePlaces(id: string): MovePlace[] {
    const { sessions } = this.plan();
    const session = sessions.find((s) => s.id === id);
    return session === undefined ? [] : movePlaces(this.#input(), this.today, sessions, session);
  }

  /**
   * Moves a session to another day (see planner/move.ts) and says what happened, or
   * why it can't go there. Null if the session is gone or already on that day.
   */
  moveAndDescribe(id: string, date: IsoDate): string | null {
    const before = this.plan().sessions;
    const session = before.find((s) => s.id === id);
    if (session === undefined || session.date === date) {
      return null;
    }
    const title = this.label(session.target).title;
    const day = formatDate(date, 'EEEE d MMMM', this.#locale);
    const move = moveSession(this.#input(), this.today, before, session, date);
    if (move === null) {
      return `"${title}" can't move to ${day}: ${this.#whyNot(session, date)}`;
    }

    const notFittingBefore = this.unplaced().outOfTimeHours;
    this.replaceSessions([...move.others, move.moved]);
    this.#beforeMove.set(before);

    const madeRoom = before.length - 1 - move.others.length;
    const lost = this.unplaced().outOfTimeHours - notFittingBefore;
    return [
      `Moved "${title}" to ${day} at ${move.moved.start} and pinned it there.`,
      madeRoom === 0 ? 'Nothing else moved.' : '',
      madeRoom === 1 ? 'One session made room and its work was planned again.' : '',
      madeRoom > 1 ? `${madeRoom} sessions made room and their work was planned again.` : '',
      lost > 0 ? `${formatHours(lost)} of it didn't fit before the deadline.` : '',
    ]
      .filter((sentence) => sentence !== '')
      .join(' ');
  }

  /** Puts the plan back as it was before the last move. */
  undoMove(): void {
    const before = this.#beforeMove();
    if (before !== null) {
      this.replaceSessions(before);
    }
  }

  #whyNot(session: StudySession, date: IsoDate): string {
    const deadline = deadlineOf(session.target, this.#input());
    if (date < this.today) {
      return 'that day is over.';
    }
    if (deadline !== null && date >= deadline) {
      return 'it has to be done before its exam or deadline.';
    }
    return "there's no room for it within your free time and daily limits.";
  }

  /** Saves the whole current plan with one session changed. */
  #saveWith(id: string, change: (session: StudySession) => StudySession): void {
    this.replaceSessions(this.plan().sessions.map((s) => (s.id === id ? change(s) : s)));
  }

  /** Replaces the saved plan, e.g. when importing a backup. Empty means "plan from scratch". */
  replaceSessions(sessions: StudySession[]): void {
    // Undo must not bring back a plan from before this one.
    this.#lastMark = null;
    this.#beforeMove.set(null);
    this.#sessions.set([...sessions]);
    this.#saveFailed.set(!this.#storage.write(STORAGE_KEY, sessions));
  }

  /**
   * Marks a session and says what happened, in a sentence for the page's
   * status region. Shared by the Today and Week pages, which both mark.
   * Returns null when the session is no longer in the plan.
   */
  markAndDescribe(id: string, status: SessionStatus): string | null {
    const session = this.plan().sessions.find((s) => s.id === id);
    if (session === undefined) {
      return null; // the plan changed under the button; nothing to mark
    }
    const title = this.label(session.target).title;
    const notFittingBefore = this.unplaced().outOfTimeHours;

    this.mark(id, status);

    if (status === 'done') {
      return `Marked "${title}" as done.`;
    }
    if (status === 'planned') {
      return `Took the mark off "${title}".`;
    }
    if (session.target.kind === 'review') {
      return `Marked "${title}" as missed. Reviews aren't planned again: they belong to the last days before the exam.`;
    }
    // Missed work is planned again; if the total that doesn't fit grew, some of it didn't.
    const lost = this.unplaced().outOfTimeHours - notFittingBefore;
    return lost > 0
      ? `Marked "${title}" as missed. ${formatHours(lost)} of it didn't fit before the deadline.`
      : `Marked "${title}" as missed. It's planned again in your free time; nothing else moved.`;
  }

  /** The sessions of each day, in time order (the planner makes them in that order). */
  readonly #byDate = computed(() => {
    const byDate = new Map<IsoDate, StudySession[]>();
    for (const session of this.plan().sessions) {
      byDate.set(session.date, [...(byDate.get(session.date) ?? []), session]);
    }
    return byDate;
  });

  readonly unplaced = computed<UnplacedSummary>(() => {
    const courseIds = new Set<string>();
    let noExamDateMinutes = 0;
    let outOfTimeMinutes = 0;
    // By id and not by name, because two projects can have the same title.
    const outOfTime = new Map<string, { id: string; name: string; hours: number }>();
    for (const work of this.plan().unplaced) {
      if (work.reason === 'no-exam-date' && work.target.kind === 'topic') {
        courseIds.add(work.target.courseId);
        noExamDateMinutes += work.minutes;
      } else {
        outOfTimeMinutes += work.minutes;
        const { target } = work;
        const { title, course } = this.label(target);
        const isProject = target.kind === 'project';
        const id = isProject ? `project-${target.projectId}` : `course-${target.courseId}`;
        const name = isProject ? `${course} · ${title}` : course;
        const hours = (outOfTime.get(id)?.hours ?? 0) + work.minutes / 60;
        outOfTime.set(id, { id, name, hours });
      }
    }
    return {
      noExamDate: this.#courses
        .courses()
        .filter((course) => courseIds.has(course.id))
        .map((course) => course.code),
      noExamDateHours: noExamDateMinutes / 60,
      outOfTimeHours: outOfTimeMinutes / 60,
      outOfTime: [...outOfTime.values()],
    };
  });

  /** Projects that are overdue or don't fit, which a course's readiness doesn't cover. */
  readonly projectProblems = computed(() =>
    projectProblems(this.#projects.projects(), this.plan(), this.today),
  );

  /** Done, planned and unplaced work per course, for the chart. */
  readonly progress = computed(() =>
    courseProgress(this.#courses.courses(), this.#projects.projects(), this.plan(), this.today),
  );

  /** A course's sessions (its topics, reviews and projects), in time order. */
  sessionsForCourse(courseId: string): StudySession[] {
    const projectIds = new Set(
      this.#projects
        .projects()
        .filter((p) => p.courseId === courseId)
        .map((p) => p.id),
    );
    return this.plan().sessions.filter(({ target }) =>
      target.kind === 'project' ? projectIds.has(target.projectId) : target.courseId === courseId,
    );
  }

  /** What's still to come, for the calendar file: the planned sessions and the exams. */
  upcomingEvents(): CalendarEvent[] {
    const sessions = this.plan()
      .sessions.filter((s) => s.status === 'planned' && s.date >= this.today)
      .map((s) => {
        const { title, course, kind } = this.label(s.target);
        return {
          id: `session-${s.id}`,
          title: `Study: ${title}`,
          description: `${course} · ${kind}`,
          date: s.date,
          start: s.start,
          end: timeAfter(s.start, s.minutes),
        };
      });
    const exams = this.#courses.courses().flatMap((course) =>
      course.exam === null || course.exam.date < this.today
        ? []
        : [
            {
              id: `exam-${course.id}`,
              title: `Exam: ${course.name}`,
              description: course.code,
              date: course.exam.date,
              start: course.exam.start,
              end: null,
            },
          ],
    );
    return [...sessions, ...exams];
  }

  sessionsOn(date: IsoDate): StudySession[] {
    return this.#byDate().get(date) ?? [];
  }

  label(target: SessionTarget): SessionLabel {
    return sessionLabel(target, this.#courses.courses(), this.#projects.projects());
  }
}
