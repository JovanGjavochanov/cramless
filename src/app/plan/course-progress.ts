// The numbers behind the "Hours per course" chart: how much of each course's work is
// done, how much has a place in the plan, and how much doesn't. Pure, so it can be
// tested without rendering anything.
import { Course, IsoDate, Project, SessionTarget } from '../core/models';
import { Plan } from '../planner/plan-types';

export interface CourseProgress {
  id: string;
  code: string;
  name: string;
  /** Minutes of sessions marked done, and of topics and projects marked confident. */
  done: number;
  /** Minutes still planned, from today on. */
  planned: number;
  /** Minutes the planner found no place for: no exam date, or not enough free time. */
  unplaced: number;
  total: number;
}

/**
 * One row per course that has any work, in the order of the course list. Missed
 * sessions, and past ones never marked, don't count: the planner has already planned
 * their work again, so it would be counted twice.
 *
 * A confident topic or project counts as done with all its hours, like on the course
 * cards (planner/readiness.ts). Its done sessions are part of those hours.
 */
export function courseProgress(
  courses: readonly Course[],
  projects: readonly Project[],
  plan: Plan,
  today: IsoDate,
): CourseProgress[] {
  const belongsTo = (target: SessionTarget, course: Course) =>
    target.kind === 'project'
      ? projects.some((p) => p.id === target.projectId && p.courseId === course.id)
      : target.courseId === course.id;

  return courses
    .map((course) => {
      const sessions = plan.sessions.filter((s) => belongsTo(s.target, course));
      const confidentTopics = course.topics.filter((t) => t.status === 'confident');
      const confidentProjects = projects.filter(
        (p) => p.courseId === course.id && p.status === 'confident',
      );
      const isConfident = (target: SessionTarget) =>
        (target.kind === 'topic' && confidentTopics.some((t) => t.id === target.topicId)) ||
        (target.kind === 'project' && confidentProjects.some((p) => p.id === target.projectId));
      const done =
        [...confidentTopics, ...confidentProjects].reduce((sum, w) => sum + w.estimatedHours, 0) *
          60 +
        sumMinutes(sessions.filter((s) => s.status === 'done' && !isConfident(s.target)));
      const planned = sumMinutes(sessions.filter((s) => s.status === 'planned' && s.date >= today));
      const unplaced = sumMinutes(plan.unplaced.filter((work) => belongsTo(work.target, course)));
      const { id, code, name } = course;
      return { id, code, name, done, planned, unplaced, total: done + planned + unplaced };
    })
    .filter((row) => row.total > 0);
}

function sumMinutes(items: readonly { minutes: number }[]): number {
  return items.reduce((sum, item) => sum + item.minutes, 0);
}
