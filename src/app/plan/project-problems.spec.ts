import { Project, StudySession } from '../core/models';
import { Plan } from '../planner/plan-types';
import { projectProblems } from './project-problems';

const TODAY = '2026-12-08';
const project: Project = {
  id: 'p1',
  courseId: 'ip',
  title: 'Web app',
  deadline: '2026-12-20',
  estimatedHours: 3,
  status: 'learning',
};
const target = { kind: 'project', projectId: 'p1' } as const;
const empty: Plan = { sessions: [], unplaced: [] };

function session(status: StudySession['status'], minutes: number): StudySession {
  const id = `${status}-${minutes}`;
  return { id, target, date: '2026-12-01', start: '16:00', minutes, status, pinned: false };
}

/** "p1 overdue 3": the project, the kind and the hours. */
function lines(projects: Project[], plan: Plan): string[] {
  return projectProblems(projects, plan, TODAY).map((p) => `${p.project.id} ${p.kind} ${p.hours}`);
}

describe('projectProblems', () => {
  it('finds nothing when all the work fits', () => {
    expect(lines([project], empty)).toEqual([]);
  });

  it('adds up the work that does not fit, for that project only', () => {
    const plan: Plan = {
      sessions: [],
      unplaced: [
        { target, minutes: 90, reason: 'out-of-time' },
        { target: { ...target, projectId: 'p2' }, minutes: 60, reason: 'out-of-time' },
        {
          target: { kind: 'topic', courseId: 'ip', topicId: 't' },
          minutes: 60,
          reason: 'out-of-time',
        },
      ],
    };

    expect(lines([project], plan)).toEqual(['p1 no-room 1.5']);
  });

  it('calls a project overdue from the day after its deadline', () => {
    expect(lines([{ ...project, deadline: '2026-12-07' }], empty)).toEqual(['p1 overdue 3']);
    expect(lines([{ ...project, deadline: TODAY }], empty)).toEqual([]);
  });

  it('counts only done sessions as finished work', () => {
    const late = { ...project, deadline: '2026-12-07' };
    const some = { ...empty, sessions: [session('done', 60), session('missed', 30)] };
    const all = { ...empty, sessions: [session('done', 60), session('done', 120)] };

    expect(lines([late], some)).toEqual(['p1 overdue 2']);
    expect(lines([late], all)).toEqual([]);
  });

  it('leaves out a confident project, also after its deadline', () => {
    const late: Project = { ...project, deadline: '2026-12-07', status: 'confident' };

    expect(lines([late], empty)).toEqual([]);
  });
});
