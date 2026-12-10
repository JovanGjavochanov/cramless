import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Course } from '../../core/models';
import { Readiness, ReadinessLevel } from '../../planner/readiness';
import { countByStatus, formatHours, totalTopicHours } from '../course-summary';

const READINESS_LABELS: Record<ReadinessLevel, string> = {
  green: 'On track.',
  yellow: 'Needs attention.',
  red: 'At risk.',
};

/** One course in the list: the main facts and a link to its page. */
@Component({
  selector: 'app-course-card',
  imports: [RouterLink, DatePipe],
  template: `
    <article class="card">
      <h2>
        <!-- The whole heading is the link, so its name is the course name. -->
        <a [routerLink]="['/courses', course().id]">
          <span class="code">{{ course().code }}</span> {{ course().name }}
        </a>
      </h2>
      <dl>
        <div>
          <dt>Exam</dt>
          <dd>
            @if (course().exam; as exam) {
              {{ exam.date | date: 'EEE d MMM' }} at {{ exam.start }}
            } @else {
              Not set yet
            }
          </dd>
        </div>
        <div>
          <dt>Topics</dt>
          <dd>{{ confident() }} of {{ course().topics.length }} confident</dd>
        </div>
        <div>
          <dt>Work</dt>
          <dd>{{ hours() }} in total, {{ pace() }} a day</dd>
        </div>
      </dl>
      <!-- The label and the reason say it in words; the colour only repeats it. -->
      <p class="readiness" [attr.data-level]="readiness().level">
        <strong>{{ levelLabel() }}</strong> {{ readiness().reason }}
      </p>
    </article>
  `,
  styles: `
    .card {
      height: 100%;
      padding: 1rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    h2 {
      margin: 0 0 0.5rem;
      font-size: 1.125rem;
    }
    a {
      color: inherit;
    }
    .code {
      display: block;
      font-size: 0.875rem;
      color: var(--text-muted);
    }
    dl {
      margin: 0;
    }
    dl div {
      display: flex;
      gap: 0.5rem;
    }
    dt {
      min-width: 4rem;
      color: var(--text-muted);
    }
    dd {
      margin: 0;
    }
    .readiness {
      margin: 0.75rem 0 0;
      padding: 0.25rem 0.5rem;
      border-left: 4px solid;
    }
    .readiness[data-level='green'] {
      border-color: var(--ok);
    }
    .readiness[data-level='yellow'] {
      border-color: var(--warn);
    }
    /* Red also gets a thicker edge, a difference that isn't only colour. */
    .readiness[data-level='red'] {
      border-left-width: 8px;
      border-color: var(--danger);
    }
  `,
})
export class CourseCard {
  readonly course = input.required<Course>();
  readonly readiness = input.required<Readiness>();

  readonly levelLabel = computed(() => READINESS_LABELS[this.readiness().level]);

  readonly confident = computed(() => countByStatus(this.course().topics, 'confident'));
  readonly hours = computed(() => formatHours(totalTopicHours(this.course().topics)));
  readonly pace = computed(() => formatHours(this.course().hoursPerDay));
}
