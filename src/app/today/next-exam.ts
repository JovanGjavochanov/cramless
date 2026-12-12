// The countdown on the Today page: which exam comes next, and in how many days.
// Pure TypeScript, no Angular, so it can be tested on its own.
import { Course, IsoDate, LocalTime } from '../core/models';
import { daysBetween } from '../planner/dates';

export interface NextExam {
  course: Course;
  date: IsoDate;
  start: LocalTime;
  /** 0 on the exam day itself. */
  daysLeft: number;
}

/**
 * The earliest exam on or after today, or null when there is none (no dates
 * yet, or every exam is over). Today's exam still counts, even after it
 * started: the page has no clock, only a date.
 */
export function nextExam(courses: readonly Course[], today: IsoDate): NextExam | null {
  let next: NextExam | null = null;
  for (const course of courses) {
    // ISO dates compare correctly as text.
    if (course.exam === null || course.exam.date < today) {
      continue;
    }
    const earlier =
      next === null ||
      course.exam.date < next.date ||
      (course.exam.date === next.date && course.exam.start < next.start);
    if (earlier) {
      next = {
        course,
        date: course.exam.date,
        start: course.exam.start,
        daysLeft: daysBetween(today, course.exam.date),
      };
    }
  }
  return next;
}

/** "today", "tomorrow", "in 9 days". */
export function countdownText(daysLeft: number): string {
  if (daysLeft === 0) {
    return 'today';
  }
  return daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
}
