// Planner v1: turns courses, projects and free time into study sessions.
//
// The approach is greedy, earliest deadline first (EDF):
// 1. Every piece of work (a topic that isn't "confident", or a project) becomes
//    a task with a deadline: the exam date or the project deadline. Work has to
//    be done by the day before, so nothing is planned on the day itself.
// 2. Tasks are sorted by deadline.
// 3. Going day by day from today, each free block is filled from its start:
//    every session goes to the first unfinished task, in deadline order, that
//    may still be worked on that day and whose course still has time left
//    under its "hours a day".
// 4. Sessions are 30 or 60 minutes: the time is rounded down to whole half
//    hours, so a 45-minute gap gets 30 and the last 1–29 minutes of a block
//    stay free. Topic hours come in half hours, so no tiny piece is left over.
// 5. Work is spread out up to the deadline (fix for v1 failure #1, Dec 7):
//    each morning, the work left for a course and deadline is divided by the
//    study days left before that deadline, and that's the most the course gets
//    today (its "pace"). Without this, a course with 4 hours a day was done
//    weeks early, with nothing in the days before the exam.
// 6. Re-planning (Dec 9): the sessions already in the plan can be passed in.
//    They stay exactly where they are, so marking one session missed never
//    moves another. Done and planned sessions count as covering their work;
//    missed ones don't, so their work is left over. Only that left-over work is
//    planned, in the free time around the sessions that are kept.
//
// Planner v2, part 1 (Dec 16), for the v1 failures in DEVLOG.md (2026-12-06):
// 7. Nothing is planned on public holidays from the university calendar
//    (failure #3). Breaks, reading week and the exam period are normal days:
//    that's when there's the most time to study.
// 8. An optional daily limit for all courses together (failure #2): without it,
//    two courses with 4 hours a day each filled a whole Saturday.
// 9. A pinned session is kept even once its work is covered, e.g. after the
//    topic is marked confident. The user chose that time, so the planner
//    doesn't take it away.
//
// Planner v2, part 2 (Dec 17), for v1 failure #6 (the self-assessment was ignored):
// 10. A topic marked "learning" needs half its estimated hours (rounded up to
//     whole half hours): part of the work is already done.
// 11. Rated hard and little known goes first. Each task gets a "priority date":
//     its deadline moved earlier by (difficulty − knowledge) days, 0 to 4, from
//     the topic's own rating or else the course's. Tasks are worked on in
//     priority-date order; the real deadline still decides when work must stop
//     and how the pace is spread.
// 12. Review sessions: on each of the last `reviewDays` study days before an
//     exam, the course gets one review (up to an hour) at the first free time
//     of the day, before any new material. A course whose topics are all
//     confident gets none. Planned reviews are placed again on every run, so
//     they're never doubled; a review marked done, missed or pinned is kept.
//
// Pure TypeScript with no Angular imports: the same input always gives the same
// plan, and the input is never changed.
import {
  Availability,
  AvailabilityBlock,
  Course,
  IsoDate,
  Project,
  SelfAssessment,
  SessionTarget,
  StudySession,
} from '../core/models';
import { addDays, minutesOfDay, timeAfter, weekdayOf } from './dates';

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

const MAX_SESSION = 60;
/** Sessions are whole multiples of this, and never shorter (see step 4). */
const STEP = 30;

/** One piece of work while it's being planned. `remaining` goes down as sessions are placed. */
interface Task {
  target: SessionTarget;
  courseId: string;
  /** The exam or deadline day: sessions must be on an earlier day. */
  deadline: IsoDate;
  /** The order tasks are worked on in (rule 11): the deadline, earlier for hard work. */
  priority: IsoDate;
  remaining: number;
}

/**
 * The plan from `today` on. `existing` is the plan so far, with what the user
 * marked done or missed; leave it out for a plan from scratch.
 */
export function buildPlan(
  input: PlanInput,
  today: IsoDate,
  existing: readonly StudySession[] = [],
): Plan {
  const unplaced: UnplacedWork[] = [];
  const tasks: Task[] = [];

  for (const course of input.courses) {
    for (const topic of course.topics) {
      if (topic.status === 'confident') {
        continue;
      }
      const target: SessionTarget = { kind: 'topic', courseId: course.id, topicId: topic.id };
      const full = topic.estimatedHours * 60;
      // Rule 10: half for a topic already being learned, in whole half hours.
      const minutes = topic.status === 'learning' ? Math.ceil(full / 2 / STEP) * STEP : full;
      if (course.exam === null) {
        unplaced.push({ target, minutes, reason: 'no-exam-date' });
      } else {
        const deadline = course.exam.date;
        const need = urgency(topic.assessment ?? course.assessment);
        tasks.push({
          target,
          courseId: course.id,
          deadline,
          priority: addDays(deadline, -need),
          remaining: minutes,
        });
      }
    }
  }
  for (const project of input.projects) {
    if (project.status !== 'confident') {
      const course = input.courses.find((c) => c.id === project.courseId);
      const need = course === undefined ? 0 : urgency(course.assessment);
      tasks.push({
        target: { kind: 'project', projectId: project.id },
        courseId: project.courseId,
        deadline: project.deadline,
        priority: addDays(project.deadline, -need),
        remaining: project.estimatedHours * 60,
      });
    }
  }

  // Earliest priority date first (rule 11), then the earliest deadline. With
  // every rating the same, that's plain earliest deadline first. Array.sort is
  // stable, so ties keep the input order (courses, their topics, then projects).
  tasks.sort(
    (a, b) => a.priority.localeCompare(b.priority) || a.deadline.localeCompare(b.deadline),
  );

  // Step 6: keep the sessions already in the plan, and take their work off.
  const taskOf = new Map(tasks.map((task) => [targetKey(task.target), task]));
  const kept = existing.filter((s) =>
    // A planned session only stays while its work is still to do; one that was
    // done, missed or pinned (rule 9) is kept as long as its topic or project exists.
    s.status === 'planned' && !s.pinned
      ? taskOf.has(targetKey(s.target))
      : targetExists(s.target, input),
  );
  // Per date: the time the kept sessions take, and the minutes each course already has.
  const taken = new Map<IsoDate, { start: number; end: number }[]>();
  const usedByDate = new Map<IsoDate, Map<string, number>>();
  for (const session of kept) {
    const start = minutesOfDay(session.start);
    taken.set(session.date, [
      ...(taken.get(session.date) ?? []),
      { start, end: start + session.minutes },
    ]);
    if (session.status === 'missed') {
      continue; // its work wasn't done, so it stays in `remaining`
    }
    const task = taskOf.get(targetKey(session.target));
    if (task !== undefined) {
      task.remaining = Math.max(0, task.remaining - session.minutes);
    }
    const courseId = courseOf(session.target, input);
    const used = usedByDate.get(session.date) ?? new Map<string, number>();
    used.set(courseId, (used.get(courseId) ?? 0) + session.minutes);
    usedByDate.set(session.date, used);
  }

  const sessions: StudySession[] = [];
  const lastDeadline = tasks.reduce((last, t) => (t.deadline > last ? t.deadline : last), today);
  const days = studyDays(input.availability, today, lastDeadline);
  const dailyLimit = new Map(input.courses.map((c) => [c.id, c.hoursPerDay * 60]));
  // Rule 8: minutes a day for all courses together.
  const dayLimit = (input.availability.dailyLimitHours ?? Infinity) * 60;

  // Rule 12: reviews go in first, so new material is planned around them.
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
      const used = usedByDate.get(day.date) ?? new Map<string, number>();
      const usedAll = [...used.values()].reduce((sum, m) => sum + m, 0);
      const fits = Math.min(
        MAX_SESSION,
        course.hoursPerDay * 60 - (used.get(course.id) ?? 0),
        dayLimit - usedAll,
      );
      const minutes = Math.floor(fits / STEP) * STEP;
      const start = already || minutes <= 0 ? null : firstFree(day, taken.get(day.date) ?? [], minutes);
      if (start === null) {
        continue; // a kept review, or no room left that day
      }
      sessions.push({
        id: `${day.date}-${timeAfter('00:00', start)}`,
        target: { kind: 'review', courseId: course.id },
        date: day.date,
        start: timeAfter('00:00', start),
        minutes,
        status: 'planned',
        pinned: false,
      });
      taken.set(day.date, [...(taken.get(day.date) ?? []), { start, end: start + minutes }]);
      used.set(course.id, (used.get(course.id) ?? 0) + minutes);
      usedByDate.set(day.date, used);
    }
  }

  for (const [index, { date, blocks }] of days.entries()) {
    // Minutes each course has used today, for its "hours a day" limit. Kept
    // sessions count: the limit is about the user's day, not about this run.
    const usedToday = new Map(usedByDate.get(date));
    let dayLeft = dayLimit - [...usedToday.values()].reduce((sum, m) => sum + m, 0);
    const pace = todaysPace(tasks, days.slice(index));
    // Minutes each course and deadline got today from this run, for its pace.
    // Kept sessions don't count here, or left-over work could never be placed.
    const pacedToday = new Map<string, number>();

    for (const block of blocks) {
      for (const gap of freeGaps(block, taken.get(date) ?? [])) {
        let start = timeAfter('00:00', gap.start);
        let free = gap.end - gap.start;

        while (free >= STEP) {
          // The daily limit caps the time this gap can give, like a shorter gap would.
          const room = Math.min(free, dayLeft);
          const pick = pickTask(tasks, date, room, usedToday, dailyLimit, pace, pacedToday);
          if (pick === null) {
            break; // nothing fits in what's left of this gap
          }
          const { task, minutes } = pick;
          sessions.push({
            id: `${date}-${start}`, // no two sessions start at the same time, so this is unique
            target: task.target,
            date,
            start,
            minutes,
            status: 'planned',
            pinned: false,
          });
          task.remaining -= minutes;
          usedToday.set(task.courseId, (usedToday.get(task.courseId) ?? 0) + minutes);
          pacedToday.set(paceKey(task), (pacedToday.get(paceKey(task)) ?? 0) + minutes);
          start = timeAfter(start, minutes);
          free -= minutes;
          dayLeft -= minutes;
        }
      }
    }
  }

  for (const task of tasks) {
    if (task.remaining > 0) {
      unplaced.push({ target: task.target, minutes: task.remaining, reason: 'out-of-time' });
    }
  }
  // Kept and new sessions together, in time order ("HH:MM" sorts as text).
  const all = [...kept, ...sessions].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
  );
  return { sessions: all, unplaced };
}

/** One string per topic, project or course review, to match sessions with their task. */
function targetKey(target: SessionTarget): string {
  switch (target.kind) {
    case 'topic':
      return `topic ${target.courseId} ${target.topicId}`;
    case 'project':
      return `project ${target.projectId}`;
    case 'review':
      return `review ${target.courseId}`; // never a task, so a planned review is placed again
  }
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

/** The course a session's work belongs to, for "hours a day" ('' for an unknown project). */
function courseOf(target: SessionTarget, input: PlanInput): string {
  if (target.kind === 'project') {
    return input.projects.find((p) => p.id === target.projectId)?.courseId ?? '';
  }
  return target.courseId;
}

/** Rule 11: how many days earlier hard, little-known work starts, 0 to 4. */
function urgency(rating: SelfAssessment): number {
  return Math.max(0, rating.difficulty - rating.knowledge);
}

/** The start (minutes since midnight) of the first free stretch of `minutes` in a day, or null. */
function firstFree(
  day: StudyDay,
  taken: readonly { start: number; end: number }[],
  minutes: number,
): number | null {
  for (const block of day.blocks) {
    const gap = freeGaps(block, taken).find((g) => g.end - g.start >= minutes);
    if (gap !== undefined) {
      return gap.start;
    }
  }
  return null;
}

/**
 * The parts of a block that no kept session takes, in minutes since midnight.
 * E.g. a 16:00–20:00 block with a session at 17:00–18:00 has two gaps:
 * 16:00–17:00 and 18:00–20:00.
 */
function freeGaps(
  block: AvailabilityBlock,
  taken: readonly { start: number; end: number }[],
): { start: number; end: number }[] {
  const gaps: { start: number; end: number }[] = [];
  let from = minutesOfDay(block.start);
  const end = minutesOfDay(block.end);
  for (const t of [...taken].sort((a, b) => a.start - b.start)) {
    if (t.end <= from || t.start >= end) {
      continue; // not inside what's left of this block
    }
    if (t.start > from) {
      gaps.push({ start: from, end: t.start });
    }
    from = Math.max(from, t.end);
  }
  if (from < end) {
    gaps.push({ start: from, end });
  }
  return gaps;
}

/** A day from today up to the last deadline that has room for at least one session. */
interface StudyDay {
  date: IsoDate;
  /** That weekday's free blocks, in start order. */
  blocks: AvailabilityBlock[];
}

/**
 * The days in [from, until) that aren't busy or a public holiday, and have a
 * block of at least STEP minutes.
 */
function studyDays(availability: Availability, from: IsoDate, until: IsoDate): StudyDay[] {
  const busy = new Set(availability.busyDays.map((day) => day.date));
  // Rule 7. Periods are inclusive, and "YYYY-MM-DD" dates compare correctly as text.
  const holidays = availability.calendar.filter((p) => p.kind === 'holiday');
  const isHoliday = (date: IsoDate) => holidays.some((p) => p.start <= date && date <= p.end);
  const days: StudyDay[] = [];
  for (let date = from; date < until; date = addDays(date, 1)) {
    const weekday = weekdayOf(date);
    const blocks = availability.blocks
      .filter((b) => b.weekday === weekday && minutesOfDay(b.end) - minutesOfDay(b.start) >= STEP)
      .sort((a, b) => a.start.localeCompare(b.start));
    if (!busy.has(date) && !isHoliday(date) && blocks.length > 0) {
      days.push({ date, blocks });
    }
  }
  return days;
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
 * The first task, in deadline order, that can get a session now, and how long
 * that session is. Null when none can.
 */
function pickTask(
  tasks: readonly Task[],
  date: IsoDate,
  free: number,
  usedToday: ReadonlyMap<string, number>,
  dailyLimit: ReadonlyMap<string, number>,
  pace: ReadonlyMap<string, number>,
  pacedToday: ReadonlyMap<string, number>,
): { task: Task; minutes: number } | null {
  for (const task of tasks) {
    if (task.remaining <= 0 || date >= task.deadline) {
      continue;
    }
    // A project whose course isn't in the input has no daily limit.
    const limit = dailyLimit.get(task.courseId) ?? Infinity;
    const limitLeft = limit - (usedToday.get(task.courseId) ?? 0);
    const paceLeft = (pace.get(paceKey(task)) ?? 0) - (pacedToday.get(paceKey(task)) ?? 0);
    const fits = Math.min(MAX_SESSION, task.remaining, free, limitLeft, paceLeft);
    // Round down to whole half hours: 45 → 30, 20 → 0 (no session).
    const minutes = Math.floor(fits / STEP) * STEP;
    if (minutes > 0) {
      return { task, minutes };
    }
  }
  return null;
}
