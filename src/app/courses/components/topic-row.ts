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
  template: `
    <span class="title">{{ topic().title }}</span>
    <span class="meta">
      {{ hours() }} ·
      <span class="badge" [class.ok]="topic().status === 'confident'">{{ status() }}</span>
      @if (assessment()) {
        <span>{{ assessment() }}</span>
      }
      <!-- The hidden words make the links "Read about JavaScript basics" and "Edit JavaScript
           basics" for screen readers. -->
      <span class="buttons">
        <a
          class="button secondary small"
          [routerLink]="['/courses', courseId(), 'topics', topic().id, 'articles']"
          >Read<span class="visually-hidden"> about {{ topic().title }}</span></a
        >
        <a
          class="button secondary small"
          [routerLink]="['/courses', courseId(), 'topics', topic().id, 'edit']"
          >Edit<span class="visually-hidden"> {{ topic().title }}</span></a
        >
      </span>
    </span>
  `,
  styles: `
    .title {
      font-weight: 500;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem;
      font-size: 0.9375rem;
      color: var(--text-muted);
    }
    /* One box for both, so on a narrow phone they move to the next line together. */
    .buttons {
      display: flex;
      gap: 0.375rem;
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
