// The user's weekly classes: the same pattern as CourseStore (private signal,
// read-only view, immutable updates, saved on every change).
import { computed, inject, Service, signal } from '@angular/core';
import { sortBlocks } from '../availability/availability-rules';
import { ClassMeeting, Weekday } from '../core/models';
import { StorageService } from '../core/storage';
import { parseTimetable } from '../data/parse-preset';

const STORAGE_KEY = 'timetable';

@Service()
export class TimetableStore {
  readonly #storage = inject(StorageService);

  readonly #saved = this.#storage.read(STORAGE_KEY, parseTimetable);

  readonly #classes = signal<ClassMeeting[]>(this.#saved.status === 'ok' ? this.#saved.value : []);
  readonly #saveFailed = signal(false);

  /** All classes in week order. A class has a day and times like a free block, so they sort alike. */
  readonly classes = computed(() => sortBlocks(this.#classes()));

  readonly loadErrors = this.#saved.status === 'corrupt' ? this.#saved.errors : [];
  readonly saveFailed = this.#saveFailed.asReadonly();

  classesOn(weekday: Weekday): ClassMeeting[] {
    return this.classes().filter((meeting) => meeting.weekday === weekday);
  }

  add(meeting: ClassMeeting): void {
    this.#commit([...this.#classes(), meeting]);
  }

  /** Classes have no id: the exact object from `classes` is the one removed. */
  remove(meeting: ClassMeeting): void {
    this.#commit(this.#classes().filter((other) => other !== meeting));
  }

  /** Removes a course's classes, when the course itself is deleted. */
  removeForCourse(courseId: string): void {
    this.#commit(this.#classes().filter((meeting) => meeting.courseId !== courseId));
  }

  /** Replaces every class, e.g. when starting from a preset. */
  replaceAll(classes: readonly ClassMeeting[]): void {
    this.#commit([...classes]);
  }

  #commit(classes: ClassMeeting[]): void {
    this.#classes.set(classes);
    this.#saveFailed.set(!this.#storage.write(STORAGE_KEY, classes));
  }
}
