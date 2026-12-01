import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../course-store';

/** One course. The topics and grade components come with the onboarding step. */
@Component({
  selector: 'app-course-detail-page',
  imports: [RouterLink],
  template: `
    @if (course(); as course) {
      <h1>{{ course.code }} {{ course.name }}</h1>
    } @else {
      <h1>Course not found</h1>
      <p>There's no course with this address. It may have been removed.</p>
      <a routerLink="/courses">Back to your courses</a>
    }
  `,
})
export class CourseDetailPage {
  readonly #store = inject(CourseStore);

  /** The `:id` from the URL, passed in by the router (withComponentInputBinding). */
  readonly id = input.required<string>();

  readonly course = computed(() => this.#store.byId(this.id()));
}
