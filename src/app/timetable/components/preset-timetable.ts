import { httpResource } from '@angular/common/http';
import { Component, computed, inject, output } from '@angular/core';
import { ClassMeeting, Preset } from '../../core/models';
import { CourseStore } from '../../courses/course-store';
import { parsePresetOrThrow, PRESET_URL } from '../../onboarding/onboarding-panel';

/** While the timetable is empty: an offer to fill it from the UACS preset, for the user's courses. */
@Component({
  selector: 'app-preset-timetable',
  template: `
    <div aria-live="polite">
      @if (preset.isLoading()) {
        <p class="muted">Looking for the UACS timetable…</p>
      } @else if (preset.error()) {
        <p>The UACS timetable couldn't be loaded. Check your connection, or add classes below.</p>
        <button type="button" class="secondary" (click)="preset.reload()">Try again</button>
      } @else if (classes().length > 0) {
        <p>
          The UACS 5th-semester timetable has {{ classes().length }}
          {{ classes().length === 1 ? 'class' : 'classes' }} for your courses.
        </p>
        <button type="button" (click)="chosen.emit(classes())">Use this timetable</button>
      }
    </div>
  `,
  styles: `
    div {
      display: grid;
      justify-items: start;
      gap: 0.75rem;
    }
  `,
})
export class PresetTimetable {
  readonly #courses = inject(CourseStore);

  readonly chosen = output<ClassMeeting[]>();

  protected readonly preset = httpResource<Preset>(() => PRESET_URL, {
    parse: parsePresetOrThrow,
  });

  /** Only classes of courses the user has: a class needs a course to belong to. */
  protected readonly classes = computed(() =>
    this.preset.hasValue()
      ? this.preset
          .value()
          .timetable.filter((meeting) => this.#courses.byId(meeting.courseId) !== undefined)
      : [],
  );
}
