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

/** The badge's colour; its text already says the level. */
const READINESS_BADGES: Record<ReadinessLevel, string> = {
  green: 'ok',
  yellow: 'warn',
  red: 'danger',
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
      <p class="readiness">
        <strong [class]="'badge ' + badge()">{{ levelLabel() }}</strong> {{ readiness().reason }}
      </p>
    </article>
  `,
  styles: `
    .card {
      height: 100%;
      grid-template-rows: auto auto 1fr; /* the readiness line sits at the bottom of every card */
    }
    h2 a {
      color: inherit;
      text-decoration: none;
    }
    h2 a:hover {
      text-decoration: underline;
    }
    h2 .code {
      display: block;
    }
    dl {
      display: grid;
      gap: 0.125rem;
      font-size: 0.9375rem;
    }
    dl div {
      display: flex;
      gap: 0.5rem;
    }
    dt {
      min-width: 4rem;
      color: var(--text-muted);
    }
    .readiness {
      align-self: end;
      padding-top: 0.75rem;
      font-size: 0.9375rem;
      border-top: 1px solid var(--border);
    }
  `,
})
export class CourseCard {
  readonly course = input.required<Course>();
  readonly readiness = input.required<Readiness>();

  readonly levelLabel = computed(() => READINESS_LABELS[this.readiness().level]);
  protected readonly badge = computed(() => READINESS_BADGES[this.readiness().level]);

  readonly confident = computed(() => countByStatus(this.course().topics, 'confident'));
  readonly hours = computed(() => formatHours(totalTopicHours(this.course().topics)));
  readonly pace = computed(() => formatHours(this.course().hoursPerDay));
}
