// Light or dark: the user's choice, or the device's setting until they choose.
import { DOCUMENT } from '@angular/common';
import { computed, inject, Service, signal } from '@angular/core';
import { ParseResult } from './parse-result';
import { StorageService } from './storage';

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = 'theme';

/** Saved data can be anything, so it's checked like the rest. */
export function parseTheme(data: unknown): ParseResult<Theme> {
  const theme = THEMES.find((option) => option === data);
  return theme === undefined
    ? { ok: false, errors: ['theme: expected system, light or dark'] }
    : { ok: true, value: theme };
}

@Service()
export class ThemeStore {
  readonly #storage = inject(StorageService);
  readonly #root = inject(DOCUMENT).documentElement;
  /** The device's own setting. Missing in the tests' browser stand-in (jsdom). */
  readonly #device = inject(DOCUMENT).defaultView?.matchMedia?.('(prefers-color-scheme: dark)');

  readonly #saved = this.#storage.read(STORAGE_KEY, parseTheme);
  // A broken value isn't worth an error message: it just follows the device again.
  readonly #theme = signal<Theme>(this.#saved.status === 'ok' ? this.#saved.value : 'system');
  readonly #deviceIsDark = signal(this.#device?.matches ?? false);

  readonly theme = this.#theme.asReadonly();

  /** What's on the screen now. */
  readonly isDark = computed(() =>
    this.#theme() === 'system' ? this.#deviceIsDark() : this.#theme() === 'dark',
  );

  constructor() {
    this.#apply();
    // The device can switch by itself, e.g. in the evening.
    this.#device?.addEventListener('change', (event) => this.#deviceIsDark.set(event.matches));
  }

  choose(theme: Theme): void {
    this.#theme.set(theme);
    this.#storage.write(STORAGE_KEY, theme);
    this.#apply();
  }

  /**
   * The colours in styles.css follow the page's `color-scheme`, so setting it on
   * <html> switches all of them, and the browser's own scrollbars and date pickers.
   */
  #apply(): void {
    const theme = this.#theme();
    this.#root.style.colorScheme = theme === 'system' ? '' : theme;
  }
}
