import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Course } from '../../core/models';
import { countByStatus, formatHours, totalTopicHours } from '../course-summary';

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
  `,
})
export class CourseCard {
  readonly course = input.required<Course>();

  readonly confident = computed(() => countByStatus(this.course().topics, 'confident'));
  readonly hours = computed(() => formatHours(totalTopicHours(this.course().topics)));
  readonly pace = computed(() => formatHours(this.course().hoursPerDay));
}
