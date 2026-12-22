import { Component, inject, input, output } from '@angular/core';
import { ClassMeeting } from '../../core/models';
import { CourseStore } from '../../courses/course-store';
import { describeBlock } from '../../availability/availability-rules';
import { Icon } from '../../shared/icon';
import { CLASS_KIND_LABELS } from '../class-form';

/** University classes as rows, for one day of the timetable and for the Today page. */
@Component({
  selector: 'app-class-list',
  imports: [Icon],
  template: `
    <ul class="rows">
      @for (meeting of classes(); track meeting) {
        <li>
          <div>
            @if (course(meeting); as course) {
              <span class="code">{{ course.code }}</span>
              <p class="name">{{ course.name }}</p>
            } @else {
              <p class="name">Unknown course</p>
            }
            <p class="chips">
              <span class="badge"
                ><app-icon name="free" />{{ meeting.start }}–{{ meeting.end }}</span
              >&ngsp;
              <span class="badge cyan">{{ kindLabels[meeting.kind] }}</span>
            </p>
          </div>
          @if (removable()) {
            <button type="button" class="secondary small" (click)="removed.emit(meeting)">
              Remove<span class="visually-hidden">
                {{ course(meeting)?.name }}, {{ describe(meeting) }}</span
              >
            </button>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .rows > li {
      flex-wrap: nowrap; /* the button stays on the right, also beside a long name */
    }
    .name {
      font-weight: 600;
    }
    .chips {
      margin-top: 0.375rem;
    }
    .badge {
      --icon-size: 0.875rem;
    }
  `,
})
export class ClassList {
  readonly #courses = inject(CourseStore);

  readonly classes = input.required<ClassMeeting[]>();
  readonly removable = input(false);
  readonly removed = output<ClassMeeting>();

  protected readonly kindLabels = CLASS_KIND_LABELS;
  protected readonly describe = describeBlock;

  protected course(meeting: ClassMeeting) {
    return this.#courses.byId(meeting.courseId);
  }
}
