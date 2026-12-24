// The student's saved music, and what's in the player now. Only the list is saved.
import { inject, Service, signal } from '@angular/core';
import { StorageService } from '../core/storage';
import { Music, parseSavedMusic } from './music';

const STORAGE_KEY = 'music';

@Service()
export class MusicStore {
  readonly #storage = inject(StorageService);

  readonly #loaded = this.#storage.read(STORAGE_KEY, parseSavedMusic);
  // A list that can't be read starts empty; the storage service keeps a copy of it.
  readonly #saved = signal<readonly Music[]>(
    this.#loaded.status === 'ok' ? this.#loaded.value : [],
  );
  readonly #current = signal<Music | null>(null);

  readonly saved = this.#saved.asReadonly();
  /** What the player shows, or null when there's no player. */
  readonly current = this.#current.asReadonly();

  play(music: Music): void {
    this.#current.set(music);
  }

  stop(): void {
    this.#current.set(null);
  }

  isSaved(id: string): boolean {
    return this.#saved().some((music) => music.id === id);
  }

  /** These return false when the browser couldn't save it, so the page can say so. */
  add({ kind, id, name }: Music): boolean {
    return this.#save([...this.#saved(), { kind, id, name }]);
  }

  remove(id: string): boolean {
    return this.#save(this.#saved().filter((music) => music.id !== id));
  }

  /** Replaces the whole list, when restoring a backup. */
  replaceAll(saved: readonly Music[]): boolean {
    return this.#save([...saved]);
  }

  /** Stops the music and forgets the list, for "delete everything". */
  reset(): void {
    this.stop();
    this.#save([]);
  }

  #save(saved: readonly Music[]): boolean {
    this.#saved.set(saved);
    return this.#storage.write(STORAGE_KEY, saved);
  }
}
