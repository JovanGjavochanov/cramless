// Readiness: is a course on track for its exam? Green, yellow or red, with the
// reason in words, so the colour is never the only signal.
//
// The rules, in order (the first that applies wins):
// 1. Every grading part has a score → green: the course is finished, so missing
//    topics or an exam date don't matter any more.
// 2. No topics, or no exam date → yellow: there's nothing to plan towards.
// 3. Every topic confident → green.
// 4. The exam has passed → green: there's nothing left to plan.
// 5. Some of the course's work doesn't fit before the exam → red. This comes
//    before missed sessions because it's the one that costs marks.
// 6. A session in the last 7 days was missed or never marked → yellow.
//    Today's sessions count only once marked missed, since the day isn't over.
//    The planner re-plans missed work, but missing sessions is the early sign
//    of falling behind. After a week it's forgotten, so one bad day
//    doesn't paint the course yellow for the whole semester.
// 7. The self-assessment (Dec 17): the course is rated hard and little known
//    (difficulty at least 3 above knowledge) and the exam is within 14 days
//    → yellow. The plan may fit on paper, but the estimate is least reliable
//    exactly there.
// 8. Otherwise → green.
//
// "Progress" isn't a separate input: it's the done sessions in the plan, plus
// topics marked confident. Pure TypeScript, no Angular.
import { Course, IsoDate, SessionTarget } from '../core/models';
import { addDays, daysBetween } from './dates';
import { Plan } from './plan-types';

export type ReadinessLevel = 'green' | 'yellow' | 'red';

export interface Readiness {
  level: ReadinessLevel;
  /** One sentence for the course card, e.g. "3 of 28 hours done." */
  reason: string;
  doneHours: number;
  totalHours: number;
}

/** How far back a missed or unmarked session still counts (rule 6). */
const RECENT_DAYS = 7;
/** How close the exam must be for a weak self-assessment to matter (rule 7). */
const WEAK_WINDOW_DAYS = 14;

export function readiness(course: Course, plan: Plan, today: IsoDate): Readiness {
  // Only exam work counts; projects have their own deadlines.
  const isThisCourse = (target: SessionTarget) =>
    target.kind === 'topic' && target.courseId === course.id;
  const sessions = plan.sessions.filter((s) => isThisCourse(s.target));

  const totalMinutes = course.topics.reduce((sum, t) => sum + t.estimatedHours * 60, 0);
  const confidentMinutes = course.topics
    .filter((t) => t.status === 'confident')
    .reduce((sum, t) => sum + t.estimatedHours * 60, 0);
  const doneMinutes =
    confidentMinutes +
    sessions.filter((s) => s.status === 'done').reduce((sum, s) => sum + s.minutes, 0);
  // Done sessions of a topic that was later marked confident would count twice.
  const done = Math.min(doneMinutes, totalMinutes);
  const hours = { doneHours: done / 60, totalHours: totalMinutes / 60 };

  // `every` is true for an empty list, so a course without parts is checked first.
  const parts = course.gradeComponents;
  if (parts.length > 0 && parts.every((part) => part.score !== null)) {
    return { level: 'green', reason: 'Every part is graded, so the course is finished.', ...hours };
  }

  if (course.topics.length === 0) {
    return { level: 'yellow', reason: 'No topics yet, so there is nothing to plan.', ...hours };
  }
  if (course.exam === null) {
    return { level: 'yellow', reason: 'No exam date yet, so nothing is planned.', ...hours };
  }
  if (confidentMinutes === totalMinutes) {
    return { level: 'green', reason: 'Every topic is marked confident.', ...hours };
  }

  if (course.exam.date < today) {
    return {
      level: 'green',
      reason: "The exam is over, so there's nothing left to plan.",
      ...hours,
    };
  }

  const notFitting = plan.unplaced
    .filter((u) => u.reason === 'out-of-time' && isThisCourse(u.target))
    .reduce((sum, u) => sum + u.minutes, 0);
  if (notFitting > 0) {
    const verb = notFitting === 60 ? "doesn't" : "don't";
    return {
      level: 'red',
      reason: `${hoursText(notFitting)} of work ${verb} fit before the exam.`,
      ...hours,
    };
  }

  const since = addDays(today, -RECENT_DAYS);
  // A past session that isn't done counts. Today's only count once marked
  // missed: an unmarked one may still happen, since the day isn't over.
  const behind = sessions.filter(
    (s) =>
      s.date >= since &&
      (s.date < today ? s.status !== 'done' : s.date === today && s.status === 'missed'),
  ).length;
  if (behind > 0) {
    const what =
      behind === 1
        ? '1 session in the last 7 days was'
        : `${behind} sessions in the last 7 days were`;
    return { level: 'yellow', reason: `${what} missed or not marked.`, ...hours };
  }

  const { knowledge, difficulty } = course.assessment;
  const daysLeft = daysBetween(today, course.exam.date);
  if (difficulty - knowledge >= 3 && daysLeft <= WEAK_WINDOW_DAYS) {
    const when = daysLeft === 0 ? 'today' : `in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
    return {
      level: 'yellow',
      reason: `You rated it hard (${difficulty}/5) and know it ${knowledge}/5, with the exam ${when}.`,
      ...hours,
    };
  }

  return {
    level: 'green',
    reason: `${hours.doneHours} of ${hoursText(totalMinutes)} done.`,
    ...hours,
  };
}

/** "1 hour", "2.5 hours". */
function hoursText(minutes: number): string {
  const hours = minutes / 60;
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}
