import { Component, computed, input } from '@angular/core';
import { StudySession } from '../../core/models';
import { timeAfter } from '../../planner/dates';
import { SessionLabel } from '../session-label';

/** One study session in the calendar: when, which course, and what to work on. */
@Component({
  selector: 'app-session-card',
  template: `
    <article class="card" [class.project]="label().kind === 'Project'">
      <p class="time">{{ session().start }}–{{ end() }}</p>
      <h3>{{ label().title }}</h3>
      <p class="meta">{{ label().course }} · {{ label().kind }} · {{ session().minutes }} min</p>
    </article>
  `,
  styles: `
    .card {
      padding: 0.5rem 0.625rem;
      border: 1px solid var(--border);
      border-left: 4px solid var(--accent);
      border-radius: 0.375rem;
      background: var(--surface);
    }
    /* Projects get a dashed edge, so the difference isn't shown by colour alone. */
    .card.project {
      border-left-style: dashed;
    }
    p,
    h3 {
      margin: 0;
    }
    h3 {
      font-size: 0.9375rem;
      line-height: 1.3;
      /* Long words are hyphenated ("Program-ming", the page is lang="en"); a word with
         no place to hyphenate still breaks rather than widening the column. */
      hyphens: auto;
      overflow-wrap: break-word;
    }
    .time,
    .meta {
      font-size: 0.8125rem;
      color: var(--text-muted);
    }
    .time {
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class SessionCard {
  readonly session = input.required<StudySession>();
  readonly label = input.required<SessionLabel>();

  protected readonly end = computed(() => timeAfter(this.session().start, this.session().minutes));
}
