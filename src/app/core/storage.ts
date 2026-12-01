// The one place that talks to localStorage. Stores go through this service,
// so storage can later move to a backend (e.g. Supabase) without touching
// any component.
import { Service } from '@angular/core';
import { ParseResult } from './parse-result';

/**
 * Every key starts with the app name and a version. If the saved shape ever
 * changes, a new version prefix means old data is never read as the new shape.
 */
const KEY_PREFIX = 'cramless.v1.';

/** What reading a saved value gave, so the UI can show the right state. */
export type StoredValue<T> =
  | { status: 'missing' } // nothing saved yet: a first visit
  | { status: 'ok'; value: T }
  | { status: 'corrupt'; errors: string[] } // saved, but it failed the runtime check
  | { status: 'unavailable' }; // the browser blocks storage (e.g. some private modes)

@Service()
export class StorageService {
  /**
   * Reads a saved value and checks it with `parse`. Never throws.
   * Corrupt data is copied to `<key>.broken` first, so the next save can't
   * overwrite the only copy of it.
   */
  read<T>(key: string, parse: (data: unknown) => ParseResult<T>): StoredValue<T> {
    const fullKey = KEY_PREFIX + key;
    let text: string | null;
    try {
      text = localStorage.getItem(fullKey);
    } catch {
      return { status: 'unavailable' };
    }
    if (text === null) {
      return { status: 'missing' };
    }

    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      this.#keepBrokenCopy(fullKey, text);
      return { status: 'corrupt', errors: ['the saved data is not valid JSON'] };
    }

    const result = parse(data);
    if (!result.ok) {
      this.#keepBrokenCopy(fullKey, text);
      return { status: 'corrupt', errors: result.errors };
    }
    return { status: 'ok', value: result.value };
  }

  /** Saves a value as JSON. Returns false when the browser refuses (storage full or blocked). */
  write(key: string, value: unknown): boolean {
    try {
      localStorage.setItem(KEY_PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  #keepBrokenCopy(fullKey: string, text: string): void {
    try {
      localStorage.setItem(`${fullKey}.broken`, text);
    } catch {
      // Nothing more we can do; the caller still reports the data as corrupt.
    }
  }
}
