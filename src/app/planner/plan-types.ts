// What goes into the planner and what comes out. Types only, so every step of
// the planner can use them without importing plan.ts itself.
import { Availability, Course, Project, SessionTarget, StudySession } from '../core/models';

export interface PlanInput {
  courses: readonly Course[];
  projects: readonly Project[];
  /** The blocks, busy days, public holidays and the daily limit are used. */
  availability: Availability;
  /**
   * How many study days before each exam get a review session (rule 12).
   * The app uses 2; left out, there are none, so the tests of the other rules
   * stay small.
   */
  reviewDays?: number;
}

/** Why some work isn't in the plan. */
export type UnplacedReason =
  | 'no-exam-date' // the course has no exam date yet, so there's no deadline to plan towards
  | 'out-of-time'; // there wasn't enough free time before the deadline

export interface UnplacedWork {
  target: SessionTarget;
  minutes: number;
  reason: UnplacedReason;
}

export interface Plan {
  sessions: StudySession[];
  /** Work that didn't fit, so the UI can warn instead of hiding it. */
  unplaced: UnplacedWork[];
}
