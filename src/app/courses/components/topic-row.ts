import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Topic } from '../../core/models';
import { assessmentSummary, formatHours, statusLabel } from '../course-summary';

/**
 * One topic in a course's list. The selector puts the component on an <li>
 * (`<li app-topic-row>`), so the page keeps a real <ul><li> list for screen readers.
 */
@Component({
  selector: 'li[app-topic-row]',
  imports: [RouterLink],
  host: { class: 'topic-row' },
  template: `
    <span class="title">{{ topic().title }}</span>
    <span class="meta">
      {{ hours() }} ·
      <span [class]="'status ' + topic().status">{{ status() }}</span> ·
      @if (assessment()) {
        {{ assessment() }} ·
      }
      <!-- The hidden words make the link "Edit JavaScript basics" for screen readers. -->
      <a [routerLink]="['/courses', courseId(), 'topics', topic().id, 'edit']"
        >Edit<span class="visually-hidden"> {{ topic().title }}</span></a
      >
    </span>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.25rem 1rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--border);
    }
    .meta {
      color: var(--text-muted);
    }
    /* The status is in words, so the bold here is only extra. */
    .status.confident {
      font-weight: 700;
    }
  `,
})
export class TopicRow {
  readonly topic = input.required<Topic>();
  /** The course the topic belongs to, for the edit link. */
  readonly courseId = input.required<string>();

  readonly hours = computed(() => formatHours(this.topic().estimatedHours));
  readonly status = computed(() => statusLabel(this.topic().status));
  readonly assessment = computed(() => assessmentSummary(this.topic().assessment));
}
