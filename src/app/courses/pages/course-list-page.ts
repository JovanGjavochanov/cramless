import { Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OnboardingPanel } from '../../onboarding/onboarding-panel';
import { PlanStore } from '../../plan/plan-store';
import { ProjectStore } from '../../projects/project-store';
import { readiness } from '../../planner/readiness';
import { CourseCard } from '../components/course-card';
import { CourseStore } from '../course-store';

/** All courses, or the first-run offer when there are none. */
@Component({
  selector: 'app-course-list-page',
  imports: [CourseCard, OnboardingPanel, RouterLink],
  template: `
    <h1 #heading tabindex="-1">Courses</h1>

    <!-- Problems with the saved data come first, so they're never missed. -->
    @switch (store.loadStatus) {
      @case ('corrupt') {
        <div class="alert" role="alert">
          <p><strong>Your saved courses couldn't be read, so the list starts empty.</strong></p>
          <p>A copy of the old data was kept in this browser. The problems were:</p>
          <ul>
            @for (problem of store.loadErrors; track problem) {
              <li>{{ problem }}</li>
            }
          </ul>
        </div>
      }
      @case ('unavailable') {
        <div class="alert" role="alert">
          <p>
            <strong>This browser blocks saving</strong>, for example in a private window. You
            can use Cramless, but your courses will be gone when you close the tab.
          </p>
        </div>
      }
    }
    <!-- Projects are saved separately; the Today and Week pages send the user here. -->
    @if (projects.loadStatus === 'corrupt') {
      <div class="alert" role="alert">
        <p><strong>Your saved projects couldn't be read, so they start empty.</strong></p>
        <p>A copy of the old data was kept in this browser. The problems were:</p>
        <ul>
          @for (problem of projects.loadErrors; track problem) {
            <li>{{ problem }}</li>
          }
        </ul>
      </div>
    }
    @if (store.saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last change couldn't be saved.</strong> The browser's storage may be
          full. It's still shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }

    @if (store.courses().length === 0) {
      <p>You don't have any courses yet.</p>
      <app-onboarding-panel (started)="focusHeading()" />
      <p class="or">Or start empty: <a routerLink="/courses/new">add your first course</a>.</p>
    } @else {
      <p><a routerLink="/courses/new">Add a course</a></p>
      <ul class="grid">
        @for (card of cards(); track card.course.id) {
          <li><app-course-card [course]="card.course" [readiness]="card.readiness" /></li>
        }
      </ul>
    }
  `,
  styles: `
    h1:focus {
      outline: none;
    }
    .or {
      margin-top: 1rem;
    }
    .alert {
      margin-bottom: 1rem;
      padding: 0.75rem 1rem;
      border: 2px solid var(--danger);
      border-radius: 0.5rem;
    }
    .alert p {
      margin: 0.25rem 0;
    }
    /* One column on a phone, as many 18rem columns as fit on wider screens. */
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class CourseListPage {
  protected readonly store = inject(CourseStore);
  protected readonly projects = inject(ProjectStore);
  readonly #plans = inject(PlanStore);

  /** Each course with its readiness, worked out from the same plan the week page shows. */
  protected readonly cards = computed(() => {
    const plan = this.#plans.plan();
    return this.store.courses().map((course) => ({
      course,
      readiness: readiness(course, plan, this.#plans.today),
    }));
  });

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  /** After the preset is loaded the panel (and its button) disappear; keep focus on the page. */
  focusHeading(): void {
    this.heading().nativeElement.focus();
  }
}
