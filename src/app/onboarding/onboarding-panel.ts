// The first-run offer: start from the UACS preset. Shown on the course list while it's empty.
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, output } from '@angular/core';
import { AvailabilityStore } from '../availability/availability-store';
import { Preset } from '../core/models';
import { CourseStore } from '../courses/course-store';
import { parsePreset } from '../data/parse-preset';
import { ProjectStore } from '../projects/project-store';
import { TimetableStore } from '../timetable/timetable-store';
import { PresetInvalidError } from './preset-error';

export const PRESET_URL = '/presets/uacs-cs-sem5.json';

/** Checks the downloaded JSON. Throwing here puts the resource in its error state. */
export function parsePresetOrThrow(data: unknown): Preset {
  const result = parsePreset(data);
  if (!result.ok) {
    throw new PresetInvalidError(result.errors);
  }
  return result.value;
}

@Component({
  selector: 'app-onboarding-panel',
  template: `
    <section class="card" aria-labelledby="onboarding-title">
      <h2 id="onboarding-title">Start from a preset</h2>
      <p>
        Load the UACS Computer Science courses for the 5th semester, with their topics, grading and
        timetable. You can change everything later.
      </p>

      <!-- One live region for every state, so screen readers hear each change. -->
      <div aria-live="polite">
        @if (preset.isLoading()) {
          <p>Loading the preset…</p>
        } @else if (preset.error()) {
          <div class="error">
            <p><strong>The preset couldn't be loaded.</strong></p>
            @if (problems().length > 0) {
              <p>The file has these problems:</p>
              <ul>
                @for (problem of problems(); track problem) {
                  <li>{{ problem }}</li>
                }
              </ul>
            } @else {
              <p>Check your connection and try again.</p>
            }
            <button type="button" (click)="preset.reload()">Try again</button>
          </div>
        } @else if (preset.hasValue()) {
          <p>{{ preset.value().name }}:</p>
          <ul class="rows">
            @for (course of preset.value().courses; track course.id) {
              <li>
                {{ course.name }} <span class="code">{{ course.code }}</span>
              </li>
            }
          </ul>
          <button type="button" (click)="start(preset.value())">
            Start with these {{ preset.value().courses.length }} courses
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    [aria-live],
    .error {
      display: grid;
      justify-items: start;
      gap: 0.75rem;
    }
    .rows {
      width: 100%;
    }
    .error strong {
      color: var(--danger);
    }
  `,
})
export class OnboardingPanel {
  readonly #courses = inject(CourseStore);
  readonly #projects = inject(ProjectStore);
  readonly #availability = inject(AvailabilityStore);
  readonly #timetable = inject(TimetableStore);

  /** Fetched as soon as the panel is shown; it's a small file. */
  readonly preset = httpResource<Preset>(() => PRESET_URL, { parse: parsePresetOrThrow });

  /** The validator's messages when the file is broken; empty for network errors. */
  readonly problems = computed(() => {
    const error = this.preset.error();
    return error instanceof PresetInvalidError ? error.problems : [];
  });

  /** Tells the page the courses were added, so it can move focus (this panel disappears). */
  readonly started = output();

  start(preset: Preset): void {
    this.#courses.replaceAll(preset.courses);
    this.#projects.replaceAll(preset.projects);
    this.#timetable.replaceAll(preset.timetable);
    this.#availability.setCalendar(preset.calendar);
    this.started.emit();
  }
}
