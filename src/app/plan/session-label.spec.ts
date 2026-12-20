import { Course, Project } from '../core/models';
import { sessionLabel } from './session-label';

const courses: Course[] = [
  {
    id: 'ip',
    code: 'CSCI-3701',
    name: 'Internet Programming',
    ects: 6,
    hoursPerDay: 2,
    exam: null,
    topics: [{ id: 'signals', title: 'Signals', estimatedHours: 3, status: 'learning' }],
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  },
];
const projects: Project[] = [
  {
    id: 'app',
    courseId: 'ip',
    title: 'Cramless',
    deadline: '2026-12-27',
    estimatedHours: 40,
    status: 'learning',
  },
];

describe('sessionLabel', () => {
  it('names the course code and the topic', () => {
    expect(sessionLabel({ kind: 'topic', courseId: 'ip', topicId: 'signals' }, courses, projects))
      .toEqual({ course: 'CSCI-3701', title: 'Signals', kind: 'Topic' });
  });

  it("names a project and its course's code", () => {
    expect(sessionLabel({ kind: 'project', projectId: 'app' }, courses, projects)).toEqual({
      course: 'CSCI-3701',
      title: 'Cramless',
      kind: 'Project',
    });
  });

  it('names a review after the course', () => {
    expect(sessionLabel({ kind: 'review', courseId: 'ip' }, courses, projects)).toEqual({
      course: 'CSCI-3701',
      title: 'Review Internet Programming',
      kind: 'Review',
    });
  });

  it('says what is missing instead of failing', () => {
    expect(sessionLabel({ kind: 'topic', courseId: 'ip', topicId: 'gone' }, courses, projects))
      .toEqual({ course: 'CSCI-3701', title: 'Unknown topic', kind: 'Topic' });
    expect(sessionLabel({ kind: 'project', projectId: 'gone' }, courses, projects)).toEqual({
      course: 'Unknown course',
      title: 'Unknown project',
      kind: 'Project',
    });
  });
});
