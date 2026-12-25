// Steps 3 and 4 of the planner: new sessions in the time that's still free.
import { IsoDate, SessionTarget, StudySession } from '../core/models';
import { Bookings } from './bookings';
import { timeAfter } from './dates';
import { firstFree, freeGaps, STEP, StudyDay } from './free-time';
import { PlanInput } from './plan-types';
import { Task } from './tasks';

const MAX_SESSION = 60;

/** Rule 12: a review on each of the last study days before an exam. */
export function placeReviews(
  input: PlanInput,
  days: readonly StudyDay[],
  kept: readonly StudySession[],
  bookings: Bookings,
): StudySession[] {
  const reviews: StudySession[] = [];
  const reviewDays = input.reviewDays ?? 0;
  for (const course of reviewDays > 0 ? input.courses : []) {
    const exam = course.exam?.date;
    if (exam === undefined || course.topics.every((t) => t.status === 'confident')) {
      continue;
    }
    // The last study days before the exam, from today on.
    for (const day of days.filter((d) => d.date < exam).slice(-reviewDays)) {
      const already = kept.some(
        (s) => s.target.kind === 'review' && s.target.courseId === course.id && s.date === day.date,
      );
      const fits = Math.min(MAX_SESSION, bookings.limitLeft(day.date, course.id));
      const minutes = Math.floor(fits / STEP) * STEP;
      const start =
        already || minutes <= 0 ? null : firstFree(day, bookings.takenOn(day.date), minutes);
      if (start !== null) {
        const target: SessionTarget = { kind: 'review', courseId: course.id };
        const review = newSession(target, day.date, start, minutes);
        reviews.push(review);
        bookings.add(review);
      } // else: a kept review, or no room left that day
    }
  }
  return reviews;
}

/**
 * Fills the free time day by day with the tasks' remaining work, which goes
 * down as sessions are placed. `paced` spreads it up to the deadline (rule 5).
 */
export function placeWork(
  tasks: readonly Task[],
  days: readonly StudyDay[],
  bookings: Bookings,
  paced: boolean,
): StudySession[] {
  const sessions: StudySession[] = [];
  for (const [index, day] of days.entries()) {
    const { date } = day;
    const pace = paced ? todaysPace(tasks, days.slice(index)) : null;
    // Minutes each course and deadline got today from this run, for its pace.
    // Kept sessions don't count here, or left-over work could never be placed.
    const pacedToday = new Map<string, number>();
    const paceLeft = (task: Task) =>
      pace === null
        ? Infinity
        : (pace.get(paceKey(task)) ?? 0) - (pacedToday.get(paceKey(task)) ?? 0);

    for (const gap of freeGaps(day, bookings.takenOn(date))) {
      let start = gap.start;
      while (gap.end - start >= STEP) {
        const pick = pickTask(tasks, date, gap.end - start, (task) =>
          Math.min(bookings.limitLeft(date, task.courseId), paceLeft(task)),
        );
        if (pick === null) {
          break; // nothing fits in what's left of this gap
        }
        const { task, minutes } = pick;
        const session = newSession(task.target, date, start, minutes);
        sessions.push(session);
        bookings.add(session);
        task.remaining -= minutes;
        pacedToday.set(paceKey(task), (pacedToday.get(paceKey(task)) ?? 0) + minutes);
        start += minutes;
      }
    }
  }
  return sessions;
}

function newSession(
  target: SessionTarget,
  date: IsoDate,
  startMinute: number,
  minutes: number,
): StudySession {
  const start = timeAfter('00:00', startMinute);
  return {
    id: `${date}-${start}`, // no two sessions start at the same time, so this is unique
    target,
    date,
    start,
    minutes,
    status: 'planned',
    pinned: false,
  };
}

/** Tasks of one course with the same deadline share a pace: a course's topics, or one project. */
function paceKey(task: Task): string {
  return `${task.courseId} ${task.deadline}`;
}

/**
 * The most minutes each course and deadline may get today: the work it has left
 * divided by the study days left before its deadline (today included), rounded
 * up to whole half hours. `daysAhead` starts with today.
 */
function todaysPace(tasks: readonly Task[], daysAhead: readonly StudyDay[]): Map<string, number> {
  const left = new Map<string, { minutes: number; deadline: IsoDate }>();
  for (const task of tasks) {
    const key = paceKey(task);
    const minutes = (left.get(key)?.minutes ?? 0) + task.remaining;
    left.set(key, { minutes, deadline: task.deadline });
  }
  const pace = new Map<string, number>();
  for (const [key, { minutes, deadline }] of left) {
    const daysLeft = daysAhead.filter((day) => day.date < deadline).length;
    // daysLeft is 0 only once the deadline has passed, and then pickTask skips the task anyway.
    pace.set(key, daysLeft === 0 ? 0 : Math.ceil(minutes / daysLeft / STEP) * STEP);
  }
  return pace;
}

/**
 * The first task, in priority order, that can get a session now, and how long
 * that session is. Null when none can. `allowed` gives the minutes a task may
 * still get today, from the daily limits and the pace.
 */
function pickTask(
  tasks: readonly Task[],
  date: IsoDate,
  free: number,
  allowed: (task: Task) => number,
): { task: Task; minutes: number } | null {
  for (const task of tasks) {
    if (task.remaining <= 0 || date >= task.deadline) {
      continue;
    }
    const fits = Math.min(MAX_SESSION, task.remaining, free, allowed(task));
    // Round down to whole half hours: 45 → 30, 20 → 0 (no session).
    const minutes = Math.floor(fits / STEP) * STEP;
    if (minutes > 0) {
      return { task, minutes };
    }
  }
  return null;
}
