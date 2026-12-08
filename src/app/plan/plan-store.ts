// The study plan, for every page that shows it. For now it's computed from the
// courses, projects and availability, so it changes as soon as they do and is
// never saved. (Marking sessions done or missed comes next, and needs saving.)
import { computed, inject, Service } from '@angular/core';
import { AvailabilityStore } from '../availability/availability-store';
import { IsoDate, SessionTarget, StudySession } from '../core/models';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { buildPlan } from '../planner/plan';
import { ProjectStore } from '../projects/project-store';
import { SessionLabel, sessionLabel } from './session-label';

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

  readonly today = inject(TODAY);

  /**
   * True when some saved data couldn't be read, so the plan was built without
   * it. The page warns instead of showing a plan that's quietly missing things.
   */
  readonly loadProblem = [
    this.#courses.loadStatus,
    this.#projects.loadStatus,
    this.#availability.loadStatus,
  ].includes('corrupt');

  readonly plan = computed(() =>
    buildPlan(
      {
        courses: this.#courses.courses(),
        projects: this.#projects.projects(),
        availability: {
          blocks: this.#availability.blocks(),
          busyDays: this.#availability.busyDays(),
          calendar: this.#availability.calendar(),
        },
      },
      this.today,
    ),
  );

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

  sessionsOn(date: IsoDate): StudySession[] {
    return this.#byDate().get(date) ?? [];
  }

  label(target: SessionTarget): SessionLabel {
    return sessionLabel(target, this.#courses.courses(), this.#projects.projects());
  }
}
