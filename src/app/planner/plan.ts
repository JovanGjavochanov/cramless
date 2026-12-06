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
//
// It's deliberately simple. Its known failures are listed in DEVLOG.md
// (2026-12-06), and planner v2 will fix them with tests for each.
//
// Pure TypeScript with no Angular imports: the same input always gives the same
// plan, and the input is never changed.
import { Availability, Course, IsoDate, Project, SessionTarget, StudySession } from '../core/models';
import { addDays, minutesOfDay, timeAfter, weekdayOf } from './dates';

export interface PlanInput {
  courses: readonly Course[];
  projects: readonly Project[];
  /** v1 uses the blocks and busy days; the university calendar isn't used yet. */
  availability: Availability;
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
  remaining: number;
}

export function buildPlan(input: PlanInput, today: IsoDate): Plan {
  const unplaced: UnplacedWork[] = [];
  const tasks: Task[] = [];

  for (const course of input.courses) {
    for (const topic of course.topics) {
      if (topic.status === 'confident') {
        continue;
      }
      const target: SessionTarget = { kind: 'topic', courseId: course.id, topicId: topic.id };
      const minutes = topic.estimatedHours * 60;
      if (course.exam === null) {
        unplaced.push({ target, minutes, reason: 'no-exam-date' });
      } else {
        tasks.push({ target, courseId: course.id, deadline: course.exam.date, remaining: minutes });
      }
    }
  }
  for (const project of input.projects) {
    if (project.status !== 'confident') {
      tasks.push({
        target: { kind: 'project', projectId: project.id },
        courseId: project.courseId,
        deadline: project.deadline,
        remaining: project.estimatedHours * 60,
      });
    }
  }

  // Earliest deadline first. Array.sort is stable, so equal deadlines keep the
  // input order (courses, then their topics, then projects).
  tasks.sort((a, b) => a.deadline.localeCompare(b.deadline));

  const sessions: StudySession[] = [];
  const lastDeadline = tasks.reduce((last, t) => (t.deadline > last ? t.deadline : last), today);
  const busy = new Set(input.availability.busyDays.map((day) => day.date));
  const dailyLimit = new Map(input.courses.map((c) => [c.id, c.hoursPerDay * 60]));

  for (let date = today; date < lastDeadline; date = addDays(date, 1)) {
    if (busy.has(date)) {
      continue;
    }
    const weekday = weekdayOf(date);
    const blocks = input.availability.blocks
      .filter((block) => block.weekday === weekday)
      .sort((a, b) => a.start.localeCompare(b.start));
    // Minutes each course has used today, for its "hours a day" limit.
    const usedToday = new Map<string, number>();

    for (const block of blocks) {
      let start = block.start;
      let free = minutesOfDay(block.end) - minutesOfDay(block.start);

      while (free >= STEP) {
        const pick = pickTask(tasks, date, free, usedToday, dailyLimit);
        if (pick === null) {
          break; // nothing fits in what's left of this block
        }
        const { task, minutes } = pick;
        sessions.push({
          id: `${date}-${start}`, // one session per start time, so this is unique
          target: task.target,
          date,
          start,
          minutes,
          status: 'planned',
          pinned: false,
        });
        task.remaining -= minutes;
        usedToday.set(task.courseId, (usedToday.get(task.courseId) ?? 0) + minutes);
        start = timeAfter(start, minutes);
        free -= minutes;
      }
    }
  }

  for (const task of tasks) {
    if (task.remaining > 0) {
      unplaced.push({ target: task.target, minutes: task.remaining, reason: 'out-of-time' });
    }
  }
  return { sessions, unplaced };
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
): { task: Task; minutes: number } | null {
  for (const task of tasks) {
    if (task.remaining <= 0 || date >= task.deadline) {
      continue;
    }
    // A project whose course isn't in the input has no daily limit.
    const limit = dailyLimit.get(task.courseId) ?? Infinity;
    const limitLeft = limit - (usedToday.get(task.courseId) ?? 0);
    const fits = Math.min(MAX_SESSION, task.remaining, free, limitLeft);
    // Round down to whole half hours: 45 → 30, 20 → 0 (no session).
    const minutes = Math.floor(fits / STEP) * STEP;
    if (minutes > 0) {
      return { task, minutes };
    }
  }
  return null;
}
