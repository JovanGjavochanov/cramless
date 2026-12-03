import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import {
  projectFormValue,
  projectFromForm,
  ProjectFormValue,
  projectSchema,
} from './project-form';

function projectForm(value: Partial<ProjectFormValue>) {
  const model = signal({
    ...projectFormValue(),
    title: 'Cramless',
    deadline: '2026-12-27',
    ...value,
  });
  return TestBed.runInInjectionContext(() => form(model, projectSchema));
}

describe('project form', () => {
  it('starts a new project with no deadline, 10 hours, not started', () => {
    expect(projectFormValue()).toEqual({
      title: '',
      deadline: '',
      estimatedHours: 10,
      status: 'not-started',
    });
  });

  it('takes the course from the page, not the form', () => {
    expect(
      projectFromForm(
        { title: ' Cramless ', deadline: '2026-12-27', estimatedHours: 40, status: 'learning' },
        'csci-3701',
      ),
    ).toEqual({
      courseId: 'csci-3701',
      title: 'Cramless',
      deadline: '2026-12-27',
      estimatedHours: 40,
      status: 'learning',
    });
  });

  it('accepts a complete project', () => {
    expect(projectForm({})().valid()).toBe(true);
  });

  it('needs a title and a deadline', () => {
    const f = projectForm({ title: '   ', deadline: '' });

    expect(f.title().errors().map((e) => e.message)).toEqual(['Enter what the project is called.']);
    expect(f.deadline().errors().map((e) => e.message)).toEqual(['Enter the deadline.']);
  });

  it.each([
    [null, false],
    [0.5, true],
    [500, true],
    [501, false],
  ])('hours %s valid: %s', (estimatedHours, valid) => {
    expect(projectForm({ estimatedHours }).estimatedHours().valid()).toBe(valid);
  });
});
