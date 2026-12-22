import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Course } from '../../core/models';
import { courseStanding, percentToGrade } from '../../grades/grades';

/** A course with its grading parts and scores, like the course cards on the my.uacs dashboard. */
@Component({
  selector: 'app-course-scores',
  imports: [RouterLink],
  template: `
    <article class="card">
      <div class="card-head">
        <span class="code">{{ course().code }}</span>
        @if (percent(); as percent) {
          <span class="badge">{{ percent }}</span>
        }
      </div>
      <h3>
        <a [routerLink]="['/courses', course().id]">{{ course().name }}</a>
      </h3>
      @if (course().gradeComponents.length === 0) {
        <p class="muted">Grading parts are not set yet.</p>
      } @else {
        <table class="table">
          <caption class="visually-hidden">
            Grading of
            {{
              course().name
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">Component</th>
              <th scope="col" class="number">Weight</th>
              <th scope="col" class="number">Score</th>
            </tr>
          </thead>
          <tbody>
            @for (part of course().gradeComponents; track part.id) {
              <tr>
                <th scope="row">{{ part.name }}</th>
                <td class="number">{{ part.weight }}%</td>
                <td class="number">{{ part.score ?? '–' }}</td>
              </tr>
            }
          </tbody>
        </table>
        <p class="muted small">{{ graded() }} of {{ course().gradeComponents.length }} graded</p>
      }
    </article>
  `,
  styles: `
    .card {
      height: 100%;
    }
    h3 {
      font-size: 1rem;
      line-height: 1.35;
    }
    h3 a {
      color: inherit;
      text-decoration: none;
    }
    h3 a:hover {
      text-decoration: underline;
    }
    .table {
      font-size: 0.875rem;
    }
    .table th,
    .table td {
      padding: 0.375rem 0.5rem;
    }
    .small {
      font-size: 0.875rem;
    }
  `,
})
export class CourseScores {
  readonly course = input.required<Course>();

  protected readonly graded = computed(
    () => this.course().gradeComponents.filter((part) => part.score !== null).length,
  );

  /** "82%, B– so far", or null before anything is graded. */
  protected readonly percent = computed(() => {
    const { soFar, final } = courseStanding(this.course().gradeComponents);
    if (soFar === null) {
      return null;
    }
    const text = `${Math.round(soFar)}%, ${percentToGrade(soFar).letter}`;
    return final === null ? `${text} so far` : text;
  });
}
