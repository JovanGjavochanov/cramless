import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { ConfirmDelete } from '../../shared/confirm-delete';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import { CourseStore } from '../course-store';
import { RatingInput } from '../../shared/rating-input';
import {
  DIFFICULTY_QUESTION,
  KNOWLEDGE_QUESTION,
  statusLabel,
  WORK_STATUSES,
} from '../course-summary';
import { topicFormValue, topicFromForm, TopicFormValue, topicSchema } from '../forms/topic-form';

/** Adds a topic (/courses/:id/topics/new) or edits one (/courses/:id/topics/:topicId/edit). */
@Component({
  selector: 'app-topic-form-page',
  imports: [FormRoot, FormField, FieldErrors, RouterLink, RatingInput, ConfirmDelete],
  template: `
    @if (!course() || (topicId() && !existing())) {
      <h1>Not found</h1>
      <p>There's no {{ course() ? 'topic' : 'course' }} with this address.</p>
      <a class="button" routerLink="/courses">Back to your courses</a>
    } @else {
      <h1>{{ existing() ? 'Edit topic' : 'Add a topic' }}</h1>
      <p>{{ course()?.code }} {{ course()?.name }}</p>

      <form class="form card" [formRoot]="topicForm">
        <div class="field">
          <label for="topic-title">Title</label>
          <input
            id="topic-title"
            [formField]="topicForm.title"
            autocomplete="off"
            aria-describedby="topic-title-errors"
            [attr.aria-invalid]="showErrors(topicForm.title())"
          />
          <app-field-errors id="topic-title-errors" [state]="topicForm.title()" />
        </div>

        <div class="field">
          <label for="topic-hours">Total hours of work</label>
          <p class="hint" id="topic-hours-hint">An estimate is fine. You can change it later.</p>
          <input
            id="topic-hours"
            type="number"
            step="0.5"
            [formField]="topicForm.estimatedHours"
            aria-describedby="topic-hours-hint topic-hours-errors"
            [attr.aria-invalid]="showErrors(topicForm.estimatedHours())"
          />
          <app-field-errors id="topic-hours-errors" [state]="topicForm.estimatedHours()" />
        </div>

        <div class="field">
          <label for="topic-status">Status</label>
          <select id="topic-status" [formField]="topicForm.status">
            @for (status of statuses; track status) {
              <option [value]="status">{{ statusLabel(status) }}</option>
            }
          </select>
        </div>

        <fieldset>
          <legend>Rate this topic (optional)</legend>
          <p class="hint">Answer both, or leave both empty.</p>
          <div class="field">
            <app-rating-input
              [formField]="topicForm.knowledge"
              [label]="knowledge.label"
              [lowLabel]="knowledge.low"
              [highLabel]="knowledge.high"
              [clearable]="true"
              describedBy="topic-knowledge-errors"
            />
            <app-field-errors id="topic-knowledge-errors" [state]="topicForm.knowledge()" />
          </div>
          <div class="field">
            <app-rating-input
              [formField]="topicForm.difficulty"
              [label]="difficulty.label"
              [lowLabel]="difficulty.low"
              [highLabel]="difficulty.high"
              [clearable]="true"
              describedBy="topic-difficulty-errors"
            />
            <app-field-errors id="topic-difficulty-errors" [state]="topicForm.difficulty()" />
          </div>
        </fieldset>

        <div class="actions">
          <button type="submit">{{ existing() ? 'Save changes' : 'Add topic' }}</button>
          <a class="button secondary" [routerLink]="['/courses', id()]">Cancel</a>
        </div>
      </form>

      @if (existing(); as topic) {
        <app-confirm-delete
          label="Delete this topic"
          [question]="
            'Delete ' + topic.title + '? Its study sessions go too. This can\\'t be undone.'
          "
          (confirmed)="remove(topic.id)"
        />
      }
    }
  `,
})
export class TopicFormPage {
  readonly #store = inject(CourseStore);
  readonly #router = inject(Router);

  /** The course's `:id`. */
  readonly id = input.required<string>();
  /** The `:topicId` when editing; undefined on .../topics/new. */
  readonly topicId = input<string>();

  readonly course = computed(() => this.#store.byId(this.id()));
  readonly existing = computed(() =>
    this.course()?.topics.find((topic) => topic.id === this.topicId()),
  );

  // See CourseFormPage for why this is a linkedSignal.
  readonly #model = linkedSignal(() => topicFormValue(this.existing()));

  readonly topicForm = form(this.#model, topicSchema, {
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
  protected readonly knowledge = KNOWLEDGE_QUESTION;
  protected readonly difficulty = DIFFICULTY_QUESTION;

  protected remove(topicId: string): void {
    this.#store.removeTopic(this.id(), topicId);
    void this.#router.navigate(['/courses', this.id()]);
  }

  #save(value: TopicFormValue): void {
    const existing = this.existing();
    if (existing) {
      this.#store.replaceTopic(this.id(), existing.id, topicFromForm(value));
    } else {
      this.#store.addTopic(this.id(), topicFromForm(value));
    }
    void this.#router.navigate(['/courses', this.id()]);
  }
}
