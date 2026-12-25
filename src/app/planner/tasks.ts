// Step 1 of the planner: what still has to be studied, and in which order.
import {
  IsoDate,
  Project,
  SelfAssessment,
  SessionTarget,
  StudySession,
  Topic,
} from '../core/models';
import { addDays } from './dates';
import { STEP } from './free-time';
import { PlanInput, UnplacedWork } from './plan-types';

/** One piece of work while it's being planned. `remaining` goes down as sessions are placed. */
export interface Task {
  target: SessionTarget;
  courseId: string;
  /** The exam or deadline day: sessions must be on an earlier day. */
  deadline: IsoDate;
  /** The order tasks are worked on in (rule 11): the deadline, earlier for hard work. */
  priority: IsoDate;
  remaining: number;
}

/**
 * Every topic and project with work to do, sorted in the order to work on them.
 * Topics of a course without an exam date can't be planned: those are `undated`.
 */
export function collectTasks(
  input: PlanInput,
  today: IsoDate,
  existing: readonly StudySession[],
): { tasks: Task[]; undated: UnplacedWork[] } {
  const undated: UnplacedWork[] = [];
  const tasks: Task[] = [];
  const doneFor = (target: SessionTarget) =>
    existing.filter((s) => s.status === 'done' && targetKey(s.target) === targetKey(target));

  for (const course of input.courses) {
    for (const topic of course.topics) {
      if (topic.status === 'confident') {
        continue;
      }
      const target: SessionTarget = { kind: 'topic', courseId: course.id, topicId: topic.id };
      const minutes = topicMinutesLeft(topic, doneFor(target));
      if (course.exam === null) {
        if (minutes > 0) {
          undated.push({ target, minutes, reason: 'no-exam-date' });
        }
      } else if (course.exam.date >= today) {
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
    if (project.status !== 'confident' && project.deadline >= today) {
      const target: SessionTarget = { kind: 'project', projectId: project.id };
      tasks.push(projectTask(project, target, input, doneFor(target)));
    }
  }

  // Earliest priority date first (rule 11), then the earliest deadline. With
  // every rating the same, that's plain earliest deadline first. Array.sort is
  // stable, so ties keep the input order (courses, their topics, then projects).
  tasks.sort(
    (a, b) => a.priority.localeCompare(b.priority) || a.deadline.localeCompare(b.deadline),
  );
  return { tasks, undated };
}

function projectTask(
  project: Project,
  target: SessionTarget,
  input: PlanInput,
  done: readonly StudySession[],
): Task {
  const course = input.courses.find((c) => c.id === project.courseId);
  const need = course === undefined ? 0 : urgency(course.assessment);
  const full = wholeSteps(project.estimatedHours * 60);
  return {
    target,
    courseId: project.courseId,
    deadline: project.deadline,
    priority: addDays(project.deadline, -need),
    remaining: Math.max(0, full - totalMinutes(done)),
  };
}

/** The work a topic still needs after its done sessions, with half off while learning (rule 10). */
function topicMinutesLeft(topic: Topic, done: readonly StudySession[]): number {
  const full = wholeSteps(topic.estimatedHours * 60);
  if (topic.status !== 'learning') {
    return Math.max(0, full - totalMinutes(done));
  }
  // Without a date it was "learning" from the start, so no session came before.
  const since = topic.learningSince ?? '';
  const before = done.filter((s) => s.date <= since);
  const after = done.filter((s) => s.date > since);
  const half = wholeSteps(Math.max(0, full - totalMinutes(before)) / 2);
  return Math.max(0, half - totalMinutes(after));
}

/** Rule 11: how many days earlier hard, little-known work starts, 0 to 4. */
function urgency(rating: SelfAssessment): number {
  return Math.max(0, rating.difficulty - rating.knowledge);
}

/** Rounded up to whole half hours, so no piece is left that's too short for a session. */
function wholeSteps(minutes: number): number {
  return Math.ceil(minutes / STEP) * STEP;
}

function totalMinutes(sessions: readonly StudySession[]): number {
  return sessions.reduce((sum, s) => sum + s.minutes, 0);
}

/** One string per topic, project or course review, to match sessions with their task. */
export function targetKey(target: SessionTarget): string {
  switch (target.kind) {
    case 'topic':
      return `topic ${target.courseId} ${target.topicId}`;
    case 'project':
      return `project ${target.projectId}`;
    case 'review':
      return `review ${target.courseId}`; // never a task, so a planned review is placed again
  }
}
