// What a session card says: which course, and which topic or project. Pure, so
// the lookups can be tested without rendering anything.
import { Course, Project, SessionTarget } from '../core/models';

export interface SessionLabel {
  /** The course code, e.g. "CSCI-3701". */
  course: string;
  /** The topic or project title, or "Review" for a course review. */
  title: string;
  kind: 'Topic' | 'Project' | 'Review';
}

/**
 * The label for a session's target. The plan is built from the same courses and
 * projects, so a missing one shouldn't happen; if it does, the card says so
 * instead of breaking the page.
 */
export function sessionLabel(
  target: SessionTarget,
  courses: readonly Course[],
  projects: readonly Project[],
): SessionLabel {
  if (target.kind === 'review') {
    const course = courses.find((c) => c.id === target.courseId);
    return {
      course: course?.code ?? 'Unknown course',
      title: `Review ${course?.name ?? 'the course'}`,
      kind: 'Review',
    };
  }
  if (target.kind === 'topic') {
    const course = courses.find((c) => c.id === target.courseId);
    const topic = course?.topics.find((t) => t.id === target.topicId);
    return {
      course: course?.code ?? 'Unknown course',
      title: topic?.title ?? 'Unknown topic',
      kind: 'Topic',
    };
  }
  const project = projects.find((p) => p.id === target.projectId);
  const course = courses.find((c) => c.id === project?.courseId);
  return {
    course: course?.code ?? 'Unknown course',
    title: project?.title ?? 'Unknown project',
    kind: 'Project',
  };
}
