// Which projects need attention. Readiness (planner/readiness.ts) is about a course's
// topics and its exam, so a project in trouble has to be found separately. Pure, so it
// can be tested without rendering anything.
import { IsoDate, Project } from '../core/models';
import { Plan } from '../planner/plan-types';

export interface ProjectProblem {
  project: Project;
  /** Overdue: the deadline is over with work left. No room: some work doesn't fit before it. */
  kind: 'overdue' | 'no-room';
  /** The work left (overdue), or the part of it that doesn't fit (no room). */
  hours: number;
}

/** The projects with a problem, in the order of the project list. */
export function projectProblems(
  projects: readonly Project[],
  plan: Plan,
  today: IsoDate,
): ProjectProblem[] {
  return projects.flatMap((project): ProjectProblem[] => {
    if (project.status === 'confident') {
      return [];
    }
    // The planner leaves a project out once its deadline is over, so look at the date first.
    if (project.deadline < today) {
      const done = plan.sessions.filter(
        ({ target, status }) =>
          target.kind === 'project' && target.projectId === project.id && status === 'done',
      );
      const hours = project.estimatedHours - sumHours(done);
      return hours > 0 ? [{ project, kind: 'overdue', hours }] : [];
    }
    const hours = sumHours(
      plan.unplaced.filter(
        ({ target }) => target.kind === 'project' && target.projectId === project.id,
      ),
    );
    return hours > 0 ? [{ project, kind: 'no-room', hours }] : [];
  });
}

function sumHours(items: readonly { minutes: number }[]): number {
  return items.reduce((sum, item) => sum + item.minutes, 0) / 60;
}
