import { TestBed } from '@angular/core/testing';
import { Project } from '../core/models';
import { ProjectStore } from './project-store';

const SAVED_KEY = 'cramless.v1.projects';

function project(id: string, courseId: string, deadline: string): Project {
  return { id, courseId, title: `Project ${id}`, deadline, estimatedHours: 10, status: 'not-started' };
}

describe('ProjectStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts empty on a first visit', () => {
    const store = TestBed.inject(ProjectStore);

    expect(store.projects()).toEqual([]);
    expect(store.loadStatus).toBe('missing');
  });

  it('loads saved projects, and reports corrupt ones', () => {
    localStorage.setItem(SAVED_KEY, JSON.stringify([{ id: 'p1', title: 'No course' }]));

    const store = TestBed.inject(ProjectStore);

    expect(store.loadStatus).toBe('corrupt');
    expect(store.loadErrors).toContain('projects[0].courseId: expected a non-empty string');
  });

  it('adds and updates a project, saving each change', () => {
    const store = TestBed.inject(ProjectStore);

    const id = store.add({
      courseId: 'csci-3701',
      title: 'Cramless',
      deadline: '2026-12-27',
      estimatedHours: 40,
      status: 'learning',
    });
    store.update(id, { estimatedHours: 45 });

    expect(store.byId(id)?.estimatedHours).toBe(45);
    expect(JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null')).toEqual(store.projects());
  });

  it("lists one course's projects by deadline", () => {
    const store = TestBed.inject(ProjectStore);
    store.replaceAll([
      project('late', 'a', '2027-01-10'),
      project('other', 'b', '2026-12-01'),
      project('early', 'a', '2026-12-15'),
    ]);

    expect(store.forCourse('a').map((p) => p.id)).toEqual(['early', 'late']);
    expect(store.projects().map((p) => p.id)).toEqual(['late', 'other', 'early']); // not re-sorted
  });
});
