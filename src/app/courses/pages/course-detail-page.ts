import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopicRow } from '../components/topic-row';
import { ProjectStore } from '../../projects/project-store';
import { CourseStore } from '../course-store';
import { formatHours, statusLabel, totalTopicHours } from '../course-summary';

/** One course: its facts, topics, projects and grading, with links to edit them. */
@Component({
  selector: 'app-course-detail-page',
  imports: [RouterLink, DatePipe, TopicRow],
  template: `
    <a routerLink="/courses">← All courses</a>

    @if (course(); as course) {
      <h1><span class="code">{{ course.code }}</span> {{ course.name }}</h1>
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
                  due {{ project.deadline | date: 'EEE d MMM' }} · {{ hours(project.estimatedHours) }}
                  · {{ statusLabel(project.status) }} ·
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
  readonly #store = inject(CourseStore);
  readonly #projects = inject(ProjectStore);

  /** The `:id` from the URL, passed in by the router (withComponentInputBinding). */
  readonly id = input.required<string>();

  readonly course = computed(() => this.#store.byId(this.id()));
  readonly totalHours = computed(() => formatHours(totalTopicHours(this.course()?.topics ?? [])));
  readonly pace = computed(() => formatHours(this.course()?.hoursPerDay ?? 0));
  readonly projects = computed(() => this.#projects.forCourse(this.id()));

  protected readonly hours = formatHours;
  protected readonly statusLabel = statusLabel;
}
