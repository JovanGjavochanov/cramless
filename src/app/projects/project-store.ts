// The user's projects: the same pattern as CourseStore (private signal,
// read-only view, immutable updates, saved on every change).
import { inject, Service, signal } from '@angular/core';
import { Project } from '../core/models';
import { StorageService } from '../core/storage';
import { parseProjects } from '../data/parse-preset';

const STORAGE_KEY = 'projects';

@Service()
export class ProjectStore {
  readonly #storage = inject(StorageService);

  readonly #saved = this.#storage.read(STORAGE_KEY, parseProjects);

  readonly #projects = signal<Project[]>(this.#saved.status === 'ok' ? this.#saved.value : []);
  readonly #saveFailed = signal(false);

  /** All projects, read-only: change them through the methods below. */
  readonly projects = this.#projects.asReadonly();

  readonly loadStatus = this.#saved.status;
  readonly loadErrors = this.#saved.status === 'corrupt' ? this.#saved.errors : [];
  readonly saveFailed = this.#saveFailed.asReadonly();

  byId(id: string): Project | undefined {
    return this.#projects().find((project) => project.id === id);
  }

  /** The projects of one course, in deadline order (ISO dates sort as text). */
  forCourse(courseId: string): Project[] {
    return this.#projects()
      .filter((project) => project.courseId === courseId)
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
  }

  add(project: Omit<Project, 'id'>): string {
    const id = crypto.randomUUID();
    this.#commit([...this.#projects(), { ...project, id }]);
    return id;
  }

  update(id: string, changes: Partial<Omit<Project, 'id'>>): void {
    this.#commit(
      this.#projects().map((project) => (project.id === id ? { ...project, ...changes } : project)),
    );
  }

  remove(id: string): void {
    this.#commit(this.#projects().filter((project) => project.id !== id));
  }

  /** Removes every project of a course, when the course itself is deleted. */
  removeForCourse(courseId: string): void {
    this.#commit(this.#projects().filter((project) => project.courseId !== courseId));
  }

  /** Replaces every project, e.g. when starting from a preset. */
  replaceAll(projects: Project[]): void {
    this.#commit([...projects]);
  }

  #commit(next: Project[]): void {
    this.#projects.set(next);
    this.#saveFailed.set(!this.#storage.write(STORAGE_KEY, next));
  }
}
