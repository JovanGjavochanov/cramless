import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { describeBlock, WEEKDAYS, weekdayName } from '../availability/availability-rules';
import { ClassKind, ClassMeeting } from '../core/models';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { weekdayOf } from '../planner/dates';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import { CLASS_KIND_LABELS, classFormValue, classFromForm, classSchema } from './class-form';
import { ClassList } from './components/class-list';
import { PresetTimetable } from './components/preset-timetable';
import { TimetableStore } from './timetable-store';

/** The weekly university classes, a card per day, and a form to add one. */
@Component({
  selector: 'app-timetable-page',
  imports: [ClassList, FieldErrors, FormField, FormRoot, PresetTimetable, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1 #heading tabindex="-1">Timetable</h1>
        <p class="lead">Your weekly classes at the university.</p>
      </div>
      @if (store.classes().length > 0) {
        <span class="badge violet"
          >{{ store.classes().length }} {{ store.classes().length === 1 ? 'class' : 'classes' }} a
          week</span
        >
      }
    </div>

    @if (store.loadErrors.length > 0) {
      <div class="alert" role="alert">
        <p><strong>Your saved timetable couldn't be read, so it starts empty.</strong></p>
        <p>A copy of the old data was kept in this browser. The problems were:</p>
        <ul>
          @for (problem of store.loadErrors; track problem) {
            <li>{{ problem }}</li>
          }
        </ul>
      </div>
    }
    @if (store.saveFailed()) {
      <div class="alert" role="alert">
        <p>
          <strong>Your last change couldn't be saved.</strong> The browser's storage may be full or
          blocked. It's shown here, but it will be lost when you close the tab.
        </p>
      </div>
    }

    <div class="note info">
      <p><strong>Classes don't block study time by themselves.</strong></p>
      <p>The plan only uses the free time you enter, so leave your classes out of it.</p>
      <a class="button secondary small" routerLink="/availability">Your free time</a>
    </div>

    @if (courses.courses().length === 0) {
      <p>A class belongs to a course, so your courses come first.</p>
      <a class="button" routerLink="/courses">Add your courses</a>
    } @else {
      @if (store.classes().length === 0) {
        <section class="card" aria-labelledby="empty-title">
          <h2 id="empty-title">No classes yet</h2>
          <app-preset-timetable (chosen)="usePreset($event)" />
        </section>
      } @else {
        <ul class="card-grid">
          @for (day of days(); track day.weekday) {
            <li>
              <section class="card" [attr.aria-labelledby]="'day-' + day.weekday">
                <div class="card-head">
                  <h2 [id]="'day-' + day.weekday">{{ dayName(day.weekday) }}</h2>
                  @if (day.isToday) {
                    <span class="badge solid">Today</span>
                  }
                </div>
                <app-class-list
                  [classes]="day.classes"
                  [removable]="true"
                  (removed)="remove($event)"
                />
              </section>
            </li>
          }
        </ul>
      }

      <section class="card" aria-labelledby="add-title">
        <h2 id="add-title">Add a class</h2>
        <form class="form" [formRoot]="classForm">
          <div class="row">
            <div class="field">
              <label for="class-course">Course</label>
              <select
                id="class-course"
                [formField]="classForm.courseId"
                aria-describedby="class-course-errors"
                [attr.aria-invalid]="showErrors(classForm.courseId())"
              >
                <option value="">Choose a course</option>
                @for (course of courses.courses(); track course.id) {
                  <option [value]="course.id">{{ course.name }}</option>
                }
              </select>
              <app-field-errors id="class-course-errors" [state]="classForm.courseId()" />
            </div>
            <div class="field">
              <label for="class-kind">Type</label>
              <select id="class-kind" [formField]="classForm.kind">
                @for (kind of kinds; track kind) {
                  <option [value]="kind">{{ kindLabels[kind] }}</option>
                }
              </select>
            </div>
          </div>
          <div class="row">
            <div class="field">
              <label for="class-day">Day</label>
              <select id="class-day" [formField]="classForm.time.weekday">
                @for (day of weekdays; track day) {
                  <option [value]="day">{{ dayName(day) }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="class-start">From</label>
              <input
                id="class-start"
                type="time"
                [formField]="classForm.time.start"
                aria-describedby="class-start-errors"
                [attr.aria-invalid]="showErrors(classForm.time.start())"
              />
              <app-field-errors id="class-start-errors" [state]="classForm.time.start()" />
            </div>
            <div class="field">
              <label for="class-end">Until</label>
              <input
                id="class-end"
                type="time"
                [formField]="classForm.time.end"
                aria-describedby="class-end-errors"
                [attr.aria-invalid]="showErrors(classForm.time.end())"
              />
              <app-field-errors id="class-end-errors" [state]="classForm.time.end()" />
            </div>
          </div>
          <div class="actions">
            <button type="submit">Add class</button>
          </div>
        </form>
      </section>
    }

    <!-- Always in the page, so screen readers announce it when the text changes. -->
    <p role="status">{{ announcement() }}</p>
  `,
  styles: `
    h1:focus {
      outline: none;
    }
    .card-grid > li > .card {
      height: 100%;
    }
  `,
})
export class TimetablePage {
  protected readonly store = inject(TimetableStore);
  protected readonly courses = inject(CourseStore);
  readonly #today = weekdayOf(inject(TODAY));

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly weekdays = WEEKDAYS;
  protected readonly dayName = weekdayName;
  protected readonly kinds: readonly ClassKind[] = ['lecture', 'exercises'];
  protected readonly kindLabels = CLASS_KIND_LABELS;
  protected readonly showErrors = showErrors;

  /** Only the days with classes, Monday first. */
  protected readonly days = computed(() =>
    WEEKDAYS.map((weekday) => ({
      weekday,
      isToday: weekday === this.#today,
      classes: this.store.classesOn(weekday),
    })).filter((day) => day.classes.length > 0),
  );

  readonly #model = signal(classFormValue());

  readonly classForm = form(
    this.#model,
    classSchema(() => this.store.classes()),
    {
      submission: {
        action: async (submitted) => {
          const meeting = classFromForm(submitted().value());
          this.store.add(meeting);
          this.announcement.set(`Added ${describeBlock(meeting)}.`);
          this.classForm().reset(classFormValue());
          return undefined;
        },
        onInvalid: (submitted) => {
          this.announcement.set('');
          submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
        },
      },
    },
  );

  /** The last thing that happened, for the status line. */
  protected readonly announcement = signal('');

  protected usePreset(classes: ClassMeeting[]): void {
    this.store.replaceAll(classes);
    this.announcement.set(`Added ${classes.length} classes.`);
    this.heading().nativeElement.focus(); // the pressed button is gone
  }

  protected remove(meeting: ClassMeeting): void {
    this.store.remove(meeting);
    this.announcement.set(`Removed ${describeBlock(meeting)}.`);
    this.heading().nativeElement.focus();
  }
}
