import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { CourseStore } from '../../courses/course-store';
import { statusLabel, WORK_STATUSES } from '../../courses/course-summary';
import { ConfirmDelete } from '../../shared/confirm-delete';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import {
  projectFormValue,
  projectFromForm,
  ProjectFormValue,
  projectSchema,
} from '../project-form';
import { ProjectStore } from '../project-store';

/** Adds a project (/courses/:id/projects/new) or edits one (.../projects/:projectId/edit). */
@Component({
  selector: 'app-project-form-page',
  imports: [FormRoot, FormField, FieldErrors, RouterLink, ConfirmDelete],
  template: `
    @if (!course() || (projectId() && !existing())) {
      <h1>Not found</h1>
      <p>There's no {{ course() ? 'project' : 'course' }} with this address.</p>
      <a class="button" routerLink="/courses">Back to your courses</a>
    } @else {
      <h1>{{ existing() ? 'Edit project' : 'Add a project' }}</h1>
      <p>{{ course()?.code }} {{ course()?.name }}</p>

      <form class="form card" [formRoot]="projectForm">
        <div class="field">
          <label for="project-title">Title</label>
          <input
            id="project-title"
            [formField]="projectForm.title"
            autocomplete="off"
            aria-describedby="project-title-errors"
            [attr.aria-invalid]="showErrors(projectForm.title())"
          />
          <app-field-errors id="project-title-errors" [state]="projectForm.title()" />
        </div>

        <div class="field">
          <label for="project-deadline">Deadline</label>
          <input
            id="project-deadline"
            type="date"
            [formField]="projectForm.deadline"
            aria-describedby="project-deadline-errors"
            [attr.aria-invalid]="showErrors(projectForm.deadline())"
          />
          <app-field-errors id="project-deadline-errors" [state]="projectForm.deadline()" />
        </div>

        <div class="field">
          <label for="project-hours">Total hours of work</label>
          <input
            id="project-hours"
            type="number"
            step="0.5"
            [formField]="projectForm.estimatedHours"
            aria-describedby="project-hours-errors"
            [attr.aria-invalid]="showErrors(projectForm.estimatedHours())"
          />
          <app-field-errors id="project-hours-errors" [state]="projectForm.estimatedHours()" />
        </div>

        <div class="field">
          <label for="project-status">Status</label>
          <select id="project-status" [formField]="projectForm.status">
            @for (status of statuses; track status) {
              <option [value]="status">{{ statusLabel(status) }}</option>
            }
          </select>
        </div>

        <div class="actions">
          <button type="submit">{{ existing() ? 'Save changes' : 'Add project' }}</button>
          <a class="button secondary" [routerLink]="['/courses', id()]">Cancel</a>
        </div>
      </form>

      @if (existing(); as project) {
        <app-confirm-delete
          label="Delete this project"
          [question]="
            'Delete ' + project.title + '? Its study sessions go too. This can\\'t be undone.'
          "
          (confirmed)="remove(project.id)"
        />
      }
    }
  `,
})
export class ProjectFormPage {
  readonly #courses = inject(CourseStore);
  readonly #projects = inject(ProjectStore);
  readonly #router = inject(Router);

  /** The course's `:id`. */
  readonly id = input.required<string>();
  /** The `:projectId` when editing; undefined on .../projects/new. */
  readonly projectId = input<string>();

  readonly course = computed(() => this.#courses.byId(this.id()));
  readonly existing = computed(() => {
    const projectId = this.projectId();
    const project = projectId === undefined ? undefined : this.#projects.byId(projectId);
    // A project of another course isn't edited through this course's address.
    return project?.courseId === this.id() ? project : undefined;
  });

  // See CourseFormPage for why this is a linkedSignal.
  readonly #model = linkedSignal(() => projectFormValue(this.existing()));

  readonly projectForm = form(this.#model, projectSchema, {
    submission: {
      action: async (submitted) => {
        this.#save(submitted().value());
        return undefined;
      },
      onInvalid: (submitted) => submitted().errorSummary()[0]?.fieldTree().focusBoundControl(),
    },
  });

  protected readonly statuses = WORK_STATUSES;
  protected readonly statusLabel = statusLabel;
  protected readonly showErrors = showErrors;

  protected remove(projectId: string): void {
    this.#projects.remove(projectId);
    void this.#router.navigate(['/courses', this.id()]);
  }

  #save(value: ProjectFormValue): void {
    const existing = this.existing();
    const project = projectFromForm(value, this.id());
    if (existing) {
      this.#projects.update(existing.id, project);
    } else {
      this.#projects.add(project);
    }
    void this.#router.navigate(['/courses', this.id()]);
  }
}
