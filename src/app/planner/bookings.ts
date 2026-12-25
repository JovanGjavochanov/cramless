// What is already booked while a plan is being made: the times that are taken,
// and how many minutes each course got on each day.
import { IsoDate, SessionTarget, StudySession } from '../core/models';
import { minutesOfDay } from './dates';
import { Interval } from './free-time';
import { PlanInput } from './plan-types';

export class Bookings {
  readonly #input: PlanInput;
  /** "Hours a day" of each course, in minutes. */
  readonly #courseLimit: ReadonlyMap<string, number>;
  /** Rule 8: minutes a day for all courses together. */
  readonly #dayLimit: number;
  readonly #taken = new Map<IsoDate, Interval[]>();
  readonly #usedByDate = new Map<IsoDate, Map<string, number>>();

  constructor(input: PlanInput) {
    this.#input = input;
    this.#courseLimit = new Map(input.courses.map((c) => [c.id, c.hoursPerDay * 60]));
    this.#dayLimit = (input.availability.dailyLimitHours ?? Infinity) * 60;
  }

  /** The times already taken on a date. */
  takenOn(date: IsoDate): readonly Interval[] {
    return this.#taken.get(date) ?? [];
  }

  add(session: StudySession): void {
    const start = minutesOfDay(session.start);
    const times = this.takenOn(session.date);
    this.#taken.set(session.date, [...times, { start, end: start + session.minutes }]);
    if (session.status === 'missed') {
      return; // it keeps its place in the plan, but used no study time
    }
    const courseId = courseOf(session.target, this.#input);
    const used = this.#usedByDate.get(session.date) ?? new Map<string, number>();
    used.set(courseId, (used.get(courseId) ?? 0) + session.minutes);
    this.#usedByDate.set(session.date, used);
  }

  /** The minutes a course may still get on a date, under its own and the day's limit. */
  limitLeft(date: IsoDate, courseId: string): number {
    const used = this.#usedByDate.get(date) ?? new Map<string, number>();
    const usedAll = [...used.values()].reduce((sum, m) => sum + m, 0);
    // A project whose course isn't in the input has no limit of its own.
    const ofCourse = (this.#courseLimit.get(courseId) ?? Infinity) - (used.get(courseId) ?? 0);
    return Math.min(ofCourse, this.#dayLimit - usedAll);
  }
}

/** The course a session's work belongs to, for "hours a day" ('' for an unknown project). */
export function courseOf(target: SessionTarget, input: PlanInput): string {
  if (target.kind === 'project') {
    return input.projects.find((p) => p.id === target.projectId)?.courseId ?? '';
  }
  return target.courseId;
}
