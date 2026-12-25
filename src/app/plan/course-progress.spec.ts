import { Course, Project, SessionTarget, StudySession } from '../core/models';
import { Plan } from '../planner/plan-types';
import { courseProgress } from './course-progress';

const TODAY = '2026-12-08';

function course(id: string): Course {
  return {
    id,
    code: id.toUpperCase(),
    name: `Course ${id}`,
    ects: 6,
    hoursPerDay: 2,
    exam: null,
    topics: [],
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

const project: Project = {
  id: 'p1',
  courseId: 'a',
  title: 'Essay',
  deadline: '2026-12-20',
  estimatedHours: 2,
  status: 'learning',
};

const topicOf = (courseId: string): SessionTarget => ({ kind: 'topic', courseId, topicId: 't' });

function session(
  target: SessionTarget,
  date: string,
  status: StudySession['status'],
  minutes = 60,
): StudySession {
  return { id: `${date}-${status}`, target, date, start: '16:00', minutes, status, pinned: false };
}

/** "a 60 30 0": the course, then done, planned and unplaced minutes. */
function lines(plan: Plan, courses = [course('a'), course('b')]): string[] {
  return courseProgress(courses, [project], plan, TODAY).map(
    (row) => `${row.id} ${row.done} ${row.planned} ${row.unplaced}`,
  );
}

describe('courseProgress', () => {
  it('adds up what is done, still planned, and without a place, per course', () => {
    const plan: Plan = {
      sessions: [
        session(topicOf('a'), '2026-12-07', 'done'),
        session(topicOf('a'), '2026-12-08', 'planned', 30),
        session(topicOf('b'), '2026-12-09', 'planned'),
      ],
      unplaced: [{ target: topicOf('b'), minutes: 90, reason: 'out-of-time' }],
    };

    expect(lines(plan)).toEqual(['a 60 30 0', 'b 0 60 90']);
    expect(courseProgress([course('b')], [], plan, TODAY)[0].total).toBe(150);
  });

  it("counts projects and reviews with their course's hours", () => {
    const plan: Plan = {
      sessions: [
        session({ kind: 'project', projectId: 'p1' }, '2026-12-08', 'done'),
        session({ kind: 'review', courseId: 'a' }, '2026-12-09', 'planned'),
      ],
      unplaced: [
        { target: { kind: 'project', projectId: 'p1' }, minutes: 30, reason: 'out-of-time' },
      ],
    };

    expect(lines(plan)).toEqual(['a 60 60 30']);
  });

  it('leaves out missed sessions and past ones never marked: their work is planned again', () => {
    const plan: Plan = {
      sessions: [
        session(topicOf('a'), '2026-12-08', 'missed'),
        session(topicOf('a'), '2026-12-07', 'planned'),
        session(topicOf('a'), '2026-12-09', 'planned'),
      ],
      unplaced: [],
    };

    expect(lines(plan)).toEqual(['a 0 60 0']);
  });

  it('counts a confident topic or project as done, without adding its done sessions again', () => {
    const known: Course = {
      ...course('a'),
      topics: [{ id: 't', title: 'Topic', estimatedHours: 3, status: 'confident' }],
    };
    const plan: Plan = { sessions: [session(topicOf('a'), '2026-12-07', 'done')], unplaced: [] };
    const finished: Project = { ...project, status: 'confident' };

    expect(courseProgress([known], [], plan, TODAY)[0]).toMatchObject({ done: 180, total: 180 });
    expect(courseProgress([known], [finished], plan, TODAY)[0].done).toBe(300);
  });

  it('leaves out a course without any work', () => {
    expect(lines({ sessions: [], unplaced: [] })).toEqual([]);
  });
});
