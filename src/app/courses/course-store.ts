// The user's courses: one instance for the whole app (the Lecture 09 pattern).
// A private writable signal, a public read-only view, and methods that build a
// new array instead of changing the old one. Every change is saved at once.
import { inject, Service, signal } from '@angular/core';
import { Course, Topic } from '../core/models';
import { StorageService } from '../core/storage';
import { TODAY } from '../core/today';
import { parseCourses } from '../data/parse-preset';

const STORAGE_KEY = 'courses';

@Service()
export class CourseStore {
  readonly #storage = inject(StorageService);
  readonly #today = inject(TODAY);

  // Read once, when the store is first injected.
  readonly #saved = this.#storage.read(STORAGE_KEY, parseCourses);

  readonly #courses = signal<Course[]>(this.#saved.status === 'ok' ? this.#saved.value : []);
  readonly #saveFailed = signal(false);

  /** All courses, read-only: change them through the methods below. */
  readonly courses = this.#courses.asReadonly();

  /** How loading the saved courses went, so the UI can show empty or error states. */
  readonly loadStatus = this.#saved.status;
  readonly loadErrors = this.#saved.status === 'corrupt' ? this.#saved.errors : [];

  /** True when the last change couldn't be saved, so the UI can warn instead of failing silently. */
  readonly saveFailed = this.#saveFailed.asReadonly();

  byId(id: string): Course | undefined {
    return this.#courses().find((course) => course.id === id);
  }

  /** Adds a course with a new id and returns that id. */
  add(course: Omit<Course, 'id'>): string {
    const id = crypto.randomUUID();
    this.#commit([...this.#courses(), { ...course, id }]);
    return id;
  }

  /** Changes some fields of one course. The id can't be changed. */
  update(id: string, changes: Partial<Omit<Course, 'id'>>): void {
    this.#commit(
      this.#courses().map((course) => (course.id === id ? { ...course, ...changes } : course)),
    );
  }

  /** Removes a course with its topics and grades. Its projects are in ProjectStore. */
  remove(id: string): void {
    this.#commit(this.#courses().filter((course) => course.id !== id));
  }

  /** Adds a topic to a course and returns the topic's new id. */
  addTopic(courseId: string, topic: Omit<Topic, 'id'>): string {
    const id = crypto.randomUUID();
    this.#updateTopics(courseId, (topics) => [...topics, { ...topic, id }]);
    return id;
  }

  /**
   * Replaces one topic with the form's version, keeping its id. Not a merge
   * like `update`: a merge would keep an old `assessment` after the user cleared it.
   */
  replaceTopic(courseId: string, topicId: string, topic: Omit<Topic, 'id'>): void {
    this.#updateTopics(courseId, (topics) =>
      topics.map((old) =>
        old.id === topicId ? { ...topic, id: topicId, ...this.#learningSince(old, topic) } : old,
      ),
    );
  }

  /** The `learningSince` field for a changed topic: set on the day it becomes "learning". */
  #learningSince(old: Topic, changed: Omit<Topic, 'id'>): Pick<Topic, 'learningSince'> {
    if (changed.status !== 'learning') {
      return {};
    }
    if (old.status !== 'learning') {
      return { learningSince: this.#today };
    }
    // It already was: keep the date, or keep it missing for a topic without one.
    return old.learningSince === undefined ? {} : { learningSince: old.learningSince };
  }

  removeTopic(courseId: string, topicId: string): void {
    this.#updateTopics(courseId, (topics) => topics.filter((topic) => topic.id !== topicId));
  }

  /** Replaces every course, e.g. when starting from a preset or importing a file. */
  replaceAll(courses: Course[]): void {
    this.#commit([...courses]);
  }

  /** Gives one course a new topics list made by `change`; the other courses are reused. */
  #updateTopics(courseId: string, change: (topics: Topic[]) => Topic[]): void {
    this.#commit(
      this.#courses().map((course) =>
        course.id === courseId ? { ...course, topics: change(course.topics) } : course,
      ),
    );
  }

  #commit(next: Course[]): void {
    this.#courses.set(next);
    this.#saveFailed.set(!this.#storage.write(STORAGE_KEY, next));
  }
}
