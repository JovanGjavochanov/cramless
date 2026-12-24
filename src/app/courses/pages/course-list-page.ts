import { Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OnboardingPanel } from '../../onboarding/onboarding-panel';
import { PlanStore } from '../../plan/plan-store';
import { ProjectStore } from '../../projects/project-store';
import { readiness } from '../../planner/readiness';
import { Icon } from '../../shared/icon';
import { CourseCard } from '../components/course-card';
import { CourseStore } from '../course-store';

/** All courses, or the first-run offer when there are none. */
@Component({
  selector: 'app-course-list-page',
  imports: [CourseCard, Icon, OnboardingPanel, RouterLink],
  template: `
    <div class="page-head">
      <h1 #heading tabindex="-1">Courses</h1>
      @if (store.courses().length > 0) {
        <a class="button" routerLink="/courses/new"><app-icon name="plus" />Add a course</a>
      }
    </div>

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
            <strong>This browser blocks saving</strong>, for example in a private window. You can
            use Cramless, but your courses will be gone when you close the tab.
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
          <strong>Your last change couldn't be saved.</strong> The browser's storage may be full.
          It's still shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }

    @if (store.courses().length === 0) {
      <p>You don't have any courses yet.</p>
      <app-onboarding-panel (started)="focusHeading()" />
      <p>Or start from scratch:</p>
      <a class="button secondary" routerLink="/courses/new">Add your first course</a>
    } @else {
      <ul class="card-grid">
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
