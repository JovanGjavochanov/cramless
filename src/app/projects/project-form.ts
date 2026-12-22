// The project form: values, conversions and rules (see course-form.ts for the pattern).
import { max, min, required, schema } from '@angular/forms/signals';
import { LIMITS } from '../core/limits';
import { Project, WorkStatus } from '../core/models';
import { requireNumber } from '../shared/forms/require-number';
import { requiredText } from '../shared/forms/required-text';
import { validDate } from '../shared/forms/valid-date';

export interface ProjectFormValue {
  title: string;
  deadline: string; // "2026-12-27", from <input type="date">
  estimatedHours: number | null;
  status: WorkStatus;
}

export function projectFormValue(project?: Project): ProjectFormValue {
  return {
    title: project?.title ?? '',
    deadline: project?.deadline ?? '',
    estimatedHours: project?.estimatedHours ?? 10,
    status: project?.status ?? 'not-started',
  };
}

/** The course comes from the page address, not from the form. */
export function projectFromForm(value: ProjectFormValue, courseId: string): Omit<Project, 'id'> {
  return {
    courseId,
    title: value.title.trim(),
    deadline: value.deadline,
    estimatedHours: requireNumber(value.estimatedHours),
    status: value.status,
  };
}

export const projectSchema = schema<ProjectFormValue>((project) => {
  requiredText(project.title, 'Enter what the project is called.');
  required(project.deadline, { message: 'Enter the deadline.' });
  validDate(project.deadline);

  const hours = `Enter from ${LIMITS.projectHours.min} to ${LIMITS.projectHours.max} hours.`;
  required(project.estimatedHours, { message: hours });
  min(project.estimatedHours, LIMITS.projectHours.min, { message: hours });
  max(project.estimatedHours, LIMITS.projectHours.max, { message: hours });
});
