import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopicRow } from '../components/topic-row';
import { ProjectStore } from '../../projects/project-store';
import { PlanStore } from '../../plan/plan-store';
import { timeAfter } from '../../planner/dates';
import { CourseStore } from '../course-store';
import { Course, Rating, SelfAssessment } from '../../core/models';
import { RatingInput } from '../../shared/rating-input';
import {
  DIFFICULTY_QUESTION,
  formatHours,
  KNOWLEDGE_QUESTION,
  statusLabel,
  totalTopicHours,
} from '../course-summary';

/** One course: its facts, topics, projects and grading, with links to edit them. */
@Component({
  selector: 'app-course-detail-page',
  imports: [RouterLink, DatePipe, TopicRow, RatingInput],
  template: `
    <a routerLink="/courses">← All courses</a>

    @if (saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last change couldn't be saved.</strong> The browser's storage may be full.
          It's shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }

    @if (course(); as course) {
      <h1>
        <span class="code">{{ course.code }}</span> {{ course.name }}
      </h1>
      <a [routerLink]="['/courses', course.id, 'edit']">Edit course</a>

      <dl class="facts">
        <div>
          <dt>Exam</dt>
          <dd>
            @if (course.exam; as exam) {
              {{ exam.date | date: 'EEEE d MMMM y' }} at {{ exam.start }}
            } @else {
              Not set yet
            }
          </dd>
        </div>
        <div>
          <dt>ECTS</dt>
          <dd>{{ course.ects }}</dd>
        </div>
        <div>
          <dt>Study pace</dt>
          <dd>Up to {{ pace() }} a day</dd>
        </div>
        <div>
          <dt>Total work</dt>
          <dd>{{ totalHours() }}</dd>
        </div>
      </dl>

      <section aria-labelledby="feel-title">
        <h2 id="feel-title">How do you feel about this course?</h2>
        <p class="hint">
          The study plan will use this to decide where your time goes. It's saved as soon as you
          choose.
        </p>
        <div class="ratings">
          <app-rating-input
            [label]="knowledge.label"
            [lowLabel]="knowledge.low"
            [highLabel]="knowledge.high"
            [value]="course.assessment.knowledge"
            (valueChange)="rate(course, 'knowledge', $event)"
          />
          <app-rating-input
            [label]="difficulty.label"
            [lowLabel]="difficulty.low"
            [highLabel]="difficulty.high"
            [value]="course.assessment.difficulty"
            (valueChange)="rate(course, 'difficulty', $event)"
          />
        </div>
      </section>

      <section aria-labelledby="topics-title">
        <h2 id="topics-title">Topics</h2>
        @if (course.topics.length > 0) {
          <ul class="topics">
            @for (topic of course.topics; track topic.id) {
              <li app-topic-row [topic]="topic" [courseId]="course.id"></li>
            }
          </ul>
        } @else {
          <p>This course has no topics yet.</p>
        }
        <p><a [routerLink]="['/courses', course.id, 'topics', 'new']">Add a topic</a></p>
      </section>

      <section aria-labelledby="projects-title">
        <h2 id="projects-title">Projects</h2>
        @if (projects().length > 0) {
          <ul class="projects">
            @for (project of projects(); track project.id) {
              <li>
                <span>{{ project.title }}</span>
                <span class="meta">
                  due {{ project.deadline | date: 'EEE d MMM' }} ·
                  {{ hours(project.estimatedHours) }} · {{ statusLabel(project.status) }} ·
                  <a [routerLink]="['/courses', course.id, 'projects', project.id, 'edit']"
                    >Edit<span class="visually-hidden"> {{ project.title }}</span></a
                  >
                </span>
              </li>
            }
          </ul>
        } @else {
          <p>This course has no projects.</p>
        }
        <p><a [routerLink]="['/courses', course.id, 'projects', 'new']">Add a project</a></p>
      </section>

      <section aria-labelledby="sessions-title">
        <h2 id="sessions-title">Study sessions</h2>
        @if (sessions().all.length === 0) {
          <p>
            Nothing is planned for this course yet.
            @if (!course.exam) {
              Add the exam date so Cramless can plan towards it.
            } @else {
              Check your <a routerLink="/availability">free time</a>.
            }
          </p>
        } @else {
          <p>
            {{ sessions().done }} done, {{ sessions().missed }} missed,
            {{ sessions().upcoming.length }} to come.
          </p>
          @if (sessions().upcoming.length > 0) {
            <ul class="projects">
              @for (session of sessions().upcoming.slice(0, 10); track session.id) {
                <li>
                  <span>{{ plan.label(session.target).title }}</span>
                  <span class="meta">
                    {{ session.date | date: 'EEE d MMM' }}, {{ session.start }}–{{
                      end(session.start, session.minutes)
                    }}
                    @if (session.pinned) {
                      · Pinned
                    }
                  </span>
                </li>
              }
            </ul>
            @if (sessions().upcoming.length > 10) {
              <p>
                And {{ sessions().upcoming.length - 10 }} more. See them all on the
                <a routerLink="/week">week view</a>.
              </p>
            }
          }
        }
      </section>

      <section aria-labelledby="grading-title">
        <h2 id="grading-title">Grading</h2>
        @if (course.gradeComponents.length > 0) {
          <table>
            <thead>
              <tr>
                <th scope="col">Part</th>
                <th scope="col">Weight</th>
                <th scope="col">Your score</th>
              </tr>
            </thead>
            <tbody>
              @for (part of course.gradeComponents; track part.id) {
                <tr>
                  <th scope="row">{{ part.name }}</th>
                  <td>{{ part.weight }}%</td>
                  <!-- null means "not graded yet", which is different from a score of 0. -->
                  <td>{{ part.score === null ? 'Not graded yet' : part.score + ' / 100' }}</td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <p>The grading for this course hasn't been published yet.</p>
        }
      </section>
    } @else {
      <h1>Course not found</h1>
      <p>There's no course with this address. It may have been removed.</p>
    }
  `,
  styles: `
    .code {
      display: block;
      font-size: 1rem;
      font-weight: 400;
      color: var(--text-muted);
    }
    .hint {
      color: var(--text-muted);
    }
    .ratings {
      display: flex;
      flex-wrap: wrap;
      gap: 1.5rem 3rem;
    }
    .alert {
      margin: 1rem 0;
      padding: 0.75rem 1rem;
      border: 2px solid var(--danger);
      border-radius: 0.5rem;
    }
    .facts div {
      display: flex;
      gap: 0.5rem;
    }
    .facts dt {
      min-width: 7rem;
      color: var(--text-muted);
    }
    .facts dd {
      margin: 0;
    }
    .topics,
    .projects {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .projects li {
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
    table {
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.375rem 1rem 0.375rem 0;
      text-align: left;
      border-bottom: 1px solid var(--border);
    }
    tbody th {
      font-weight: 400;
    }
  `,
})
export class CourseDetailPage {
  protected readonly store = inject(CourseStore);
  readonly #projects = inject(ProjectStore);
  protected readonly plan = inject(PlanStore);

  /** The `:id` from the URL, passed in by the router (withComponentInputBinding). */
  readonly id = input.required<string>();

  readonly course = computed(() => this.store.byId(this.id()));
  readonly totalHours = computed(() => formatHours(totalTopicHours(this.course()?.topics ?? [])));
  readonly pace = computed(() => formatHours(this.course()?.hoursPerDay ?? 0));
  readonly projects = computed(() => this.#projects.forCourse(this.id()));
  /** The course's sessions: counts of what's done and missed, and what's still to come. */
  readonly sessions = computed(() => {
    const all = this.plan.sessionsForCourse(this.id());
    return {
      all,
      done: all.filter((s) => s.status === 'done').length,
      missed: all.filter((s) => s.status === 'missed').length,
      // Today's planned ones count as to come: the day isn't over.
      upcoming: all.filter((s) => s.status === 'planned' && s.date >= this.plan.today),
    };
  });
  /** A project form saves and comes back here, so a failed project save is shown here too. */
  protected readonly saveFailed = computed(
    () => this.store.saveFailed() || this.#projects.saveFailed(),
  );

  protected readonly hours = formatHours;
  protected readonly end = timeAfter;
  protected readonly statusLabel = statusLabel;
  protected readonly knowledge = KNOWLEDGE_QUESTION;
  protected readonly difficulty = DIFFICULTY_QUESTION;

  /** Saves one rating at once. A course is always rated, so null (cleared) is ignored. */
  rate(course: Course, question: keyof SelfAssessment, value: Rating | null): void {
    if (value === null) {
      return;
    }
    this.store.update(course.id, { assessment: { ...course.assessment, [question]: value } });
  }
}
