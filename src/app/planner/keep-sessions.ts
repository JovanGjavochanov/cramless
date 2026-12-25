// Step 2 of the planner: which sessions of the old plan stay where they are.
import { IsoDate, SessionTarget, StudySession } from '../core/models';
import { Bookings } from './bookings';
import { isFree, StudyDay } from './free-time';
import { PlanInput } from './plan-types';
import { targetKey, Task } from './tasks';

/**
 * The sessions of `existing` that stay in the plan. They are added to
 * `bookings`, and the work they cover is taken off the tasks' `remaining`.
 */
export function keepSessions(
  existing: readonly StudySession[],
  input: PlanInput,
  today: IsoDate,
  tasks: readonly Task[],
  days: readonly StudyDay[],
  bookings: Bookings,
): StudySession[] {
  const taskOf = new Map(tasks.map((task) => [targetKey(task.target), task]));

  // First the ones that never move: marked, pinned (rule 9) or in the past.
  const isFixed = (s: StudySession) => s.status !== 'planned' || s.pinned || s.date < today;
  const kept = existing.filter(
    (s) =>
      isFixed(s) &&
      targetExists(s.target, input) &&
      // Never marked, and its work is no longer to do: nothing worth keeping.
      (s.status !== 'planned' || s.pinned || taskOf.has(targetKey(s.target))),
  );
  for (const session of kept) {
    bookings.add(session);
    const task = taskOf.get(targetKey(session.target));
    // Done work was already taken off in collectTasks, and missed work is still
    // to do. A pinned session covers its work if it can still happen in time
    // (rule 14: a past one never marked can't).
    if (
      session.status === 'planned' &&
      task !== undefined &&
      session.date >= today &&
      session.date < task.deadline
    ) {
      task.remaining = Math.max(0, task.remaining - session.minutes);
    }
  }

  // Then the planned ones, earliest first, as long as they're still possible (rule 13).
  const dayOf = new Map(days.map((day) => [day.date, day]));
  for (const session of existing.filter((s) => !isFixed(s)).sort(byTime)) {
    const task = taskOf.get(targetKey(session.target));
    const day = dayOf.get(session.date);
    if (
      task !== undefined &&
      day !== undefined &&
      session.date < task.deadline &&
      session.minutes <= task.remaining &&
      session.minutes <= bookings.limitLeft(session.date, task.courseId) &&
      isFree(day, bookings.takenOn(session.date), session)
    ) {
      kept.push(session);
      bookings.add(session);
      task.remaining -= session.minutes;
    }
  }
  return kept;
}

function targetExists(target: SessionTarget, input: PlanInput): boolean {
  switch (target.kind) {
    case 'topic': {
      const course = input.courses.find((c) => c.id === target.courseId);
      return course?.topics.some((t) => t.id === target.topicId) ?? false;
    }
    case 'project':
      return input.projects.some((p) => p.id === target.projectId);
    case 'review':
      return input.courses.some((c) => c.id === target.courseId);
  }
}

/** Sorts sessions by date, then start time. */
export function byTime(a: StudySession, b: StudySession): number {
  return a.date.localeCompare(b.date) || a.start.localeCompare(b.start);
}
