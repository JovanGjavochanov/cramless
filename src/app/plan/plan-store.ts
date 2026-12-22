// The study plan, for every page that shows it.
//
// Until the user marks or pins a session, the plan is computed fresh from the courses,
// projects and availability. Marking or pinning one saves the whole plan with the mark,
// and from then on the planner gets the saved sessions back: they stay where
// they are while they're still possible (planner rule 13), and only work that
// isn't covered (a missed session's, or a new course's) is planned around them.
// That's what keeps a missed session from moving every other day.
import { computed, inject, InjectionToken, Service, signal } from '@angular/core';
import { AvailabilityStore } from '../availability/availability-store';
import { IsoDate, SessionStatus, SessionTarget, StudySession } from '../core/models';
import { StorageService } from '../core/storage';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { formatHours } from '../courses/course-summary';
import { parseSessions } from '../data/parse-preset';
import { buildPlan } from '../planner/plan';
import { timeAfter } from '../planner/dates';
import { ProjectStore } from '../projects/project-store';
import { CalendarEvent } from './calendar-file';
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
}

@Service()
export class PlanStore {
  readonly #courses = inject(CourseStore);
  readonly #projects = inject(ProjectStore);
  readonly #availability = inject(AvailabilityStore);
  readonly #storage = inject(StorageService);
  readonly #reviewDays = inject(REVIEW_DAYS);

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

  readonly plan = computed(() =>
    buildPlan(
      {
        courses: this.#courses.courses(),
        projects: this.#projects.projects(),
        availability: {
          blocks: this.#availability.blocks(),
          busyDays: this.#availability.busyDays(),
          calendar: this.#availability.calendar(),
          dailyLimitHours: this.#availability.dailyLimitHours() ?? undefined,
        },
        reviewDays: this.#reviewDays,
      },
      this.today,
      this.#sessions(),
    ),
  );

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
      : `Pinned "${title}" to ${session.date} at ${session.start}.`;
  }

  /** Saves the whole current plan with one session changed. */
  #saveWith(id: string, change: (session: StudySession) => StudySession): void {
    this.replaceSessions(this.plan().sessions.map((s) => (s.id === id ? change(s) : s)));
  }

  /** Replaces the saved plan, e.g. when importing a backup. Empty means "plan from scratch". */
  replaceSessions(sessions: StudySession[]): void {
    this.#lastMark = null; // Undo must not bring back a plan from before this one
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
    for (const work of this.plan().unplaced) {
      if (work.reason === 'no-exam-date' && work.target.kind === 'topic') {
        courseIds.add(work.target.courseId);
        noExamDateMinutes += work.minutes;
      } else {
        outOfTimeMinutes += work.minutes;
      }
    }
    return {
      noExamDate: this.#courses
        .courses()
        .filter((course) => courseIds.has(course.id))
        .map((course) => course.code),
      noExamDateHours: noExamDateMinutes / 60,
      outOfTimeHours: outOfTimeMinutes / 60,
    };
  });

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
