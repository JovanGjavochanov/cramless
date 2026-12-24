import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopicRow } from '../components/topic-row';
import { ProjectStore } from '../../projects/project-store';
import { PlanStore } from '../../plan/plan-store';
import { timeAfter } from '../../planner/dates';
import { CourseStore } from '../course-store';
import { Course, Rating, SelfAssessment } from '../../core/models';
import { GradeCalculator } from '../../grades/grade-calculator';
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
  imports: [RouterLink, DatePipe, TopicRow, RatingInput, GradeCalculator],
  template: `
    <a class="back button secondary small" routerLink="/courses">← All courses</a>

    @if (saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last change couldn't be saved.</strong> The browser's storage may be full.
          It's shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }

    @if (course(); as course) {
      <div class="page-head">
        <h1>
          <span class="code">{{ course.code }}</span> {{ course.name }}
        </h1>
        <a class="button secondary" [routerLink]="['/courses', course.id, 'edit']">Edit course</a>
      </div>

      <dl class="stats">
        <div>
          <dt>Exam</dt>
          <dd>
            @if (course.exam; as exam) {
              {{ exam.date | date: 'd MMM y' }}
              <span class="sub">{{ exam.date | date: 'EEEE' }} at {{ exam.start }}</span>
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

      <section class="card" aria-labelledby="feel-title">
        <h2 id="feel-title">Rate this course</h2>
        <p class="hint">
          The plan uses your answers to decide what to study first. They're saved automatically.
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

      <section class="card" aria-labelledby="topics-title">
        <div class="card-head">
          <h2 id="topics-title">Topics</h2>
          <a class="button secondary small" [routerLink]="['/courses', course.id, 'topics', 'new']"
            >Add a topic</a
          >
        </div>
        @if (course.topics.length > 0) {
          <ul class="rows">
            @for (topic of course.topics; track topic.id) {
              <li app-topic-row [topic]="topic" [courseId]="course.id"></li>
            }
          </ul>
        } @else {
          <p>This course has no topics yet.</p>
        }
      </section>

      <section class="card" aria-labelledby="projects-title">
        <div class="card-head">
          <h2 id="projects-title">Projects</h2>
          <a
            class="button secondary small"
            [routerLink]="['/courses', course.id, 'projects', 'new']"
            >Add a project</a
          >
        </div>
        @if (projects().length > 0) {
          <ul class="rows">
            @for (project of projects(); track project.id) {
              <li>
                <span class="title">{{ project.title }}</span>
                <span class="meta">
                  due {{ project.deadline | date: 'EEE d MMM' }} ·
                  {{ hours(project.estimatedHours) }} ·
                  @if (overdue().has(project.id)) {
                    <span class="badge danger">Overdue</span>
                  }
                  <span class="badge" [class.ok]="project.status === 'confident'">{{
                    statusLabel(project.status)
                  }}</span>
                  <a
                    class="button secondary small"
                    [routerLink]="['/courses', course.id, 'projects', project.id, 'edit']"
                    >Edit<span class="visually-hidden"> {{ project.title }}</span></a
                  >
                </span>
              </li>
            }
          </ul>
        } @else {
          <p>This course has no projects.</p>
        }
      </section>

      <section class="card" aria-labelledby="sessions-title">
        <h2 id="sessions-title">Study sessions</h2>
        @if (sessions().all.length === 0) {
          <p>
            Nothing is planned for this course yet.
            @if (!course.exam) {
              Add the exam date so Cramless can plan towards it.
            } @else {
              Check whether you have free time before the exam.
            }
          </p>
          @if (course.exam) {
            <a class="button secondary small" routerLink="/availability">Check your free time</a>
          }
        } @else {
          <p>
            {{ sessions().done }} done, {{ sessions().missed }} missed,
            {{ sessions().upcoming.length }} to come.
          </p>
          @if (sessions().upcoming.length > 0) {
            <ul class="rows">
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
              <p>And {{ sessions().upcoming.length - 10 }} more.</p>
              <a class="button secondary small" routerLink="/week">See the whole week</a>
            }
          }
        }
      </section>

      <section class="card" aria-labelledby="grading-title">
        <div class="card-head">
          <h2 id="grading-title">Grading</h2>
          <a class="button secondary small" [routerLink]="['/courses', course.id, 'grading']">{{
            course.gradeComponents.length > 0 ? 'Edit the grading parts' : 'Add the grading parts'
          }}</a>
        </div>
        @if (course.gradeComponents.length > 0) {
          <app-grade-calculator
            [parts]="course.gradeComponents"
            (saved)="store.update(course.id, { gradeComponents: $event })"
          />
        } @else {
          <p>No grading parts yet. Add them from the syllabus to see where your grade stands.</p>
        }
      </section>
    } @else {
      <h1>Course not found</h1>
      <p>There's no course with this address. It may have been removed.</p>
    }
  `,
  styles: `
    .back {
      justify-self: start;
    }
    h1 .code {
      display: block;
      font-size: 0.9375rem;
    }
    .ratings {
      display: flex;
      flex-wrap: wrap;
      gap: 1.5rem 3rem;
    }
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
  /** The ids of the projects whose deadline is over with work left. */
  readonly overdue = computed(
    () =>
      new Set(
        this.plan
          .projectProblems()
          .filter((problem) => problem.kind === 'overdue')
          .map((problem) => problem.project.id),
      ),
  );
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
