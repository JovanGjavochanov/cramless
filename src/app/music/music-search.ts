import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, output, signal } from '@angular/core';
import { form, FormField, FormRoot, maxLength } from '@angular/forms/signals';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import { requiredText } from '../shared/forms/required-text';
import { FoundMusic, Music, MusicKind, parseFoundMusic } from './music';
import { MusicStore } from './music-store';

interface Search {
  text: string;
  kind: MusicKind;
}

/** Finds songs and playlists on YouTube by name, to play or to save. */
@Component({
  selector: 'app-music-search',
  imports: [FormField, FormRoot, FieldErrors],
  template: `
    <form class="form" role="search" [formRoot]="searchForm">
      <div class="field">
        <label for="music-search">Search YouTube</label>
        <div class="box">
          <input
            id="music-search"
            type="search"
            autocomplete="off"
            [formField]="searchForm.text"
            aria-describedby="music-search-errors"
            [attr.aria-invalid]="showErrors(searchForm.text())"
          />
          <button type="submit">Search</button>
        </div>
        <app-field-errors id="music-search-errors" [state]="searchForm.text()" />
      </div>
      <fieldset>
        <legend class="visually-hidden">Search for</legend>
        <label class="choice">
          <input type="radio" value="video" [formField]="searchForm.kind" /> Songs
        </label>
        <label class="choice">
          <input type="radio" value="playlist" [formField]="searchForm.kind" /> Playlists
        </label>
      </fieldset>
    </form>

    <!-- Always in the page, so screen readers announce it when the text changes. -->
    <p role="status" class="hint">{{ status() }}</p>

    @if (problem(); as problem) {
      <p class="alert" role="alert">{{ problem }}</p>
    } @else if (found.hasValue() && found.value().length > 0) {
      <ul class="rows" aria-label="Search results">
        @for (music of found.value(); track music.id) {
          <li>
            <span class="name"
              >{{ music.name }} <span class="muted">{{ music.channel }}</span></span
            >
            <span class="actions">
              <button
                type="button"
                class="small"
                [attr.aria-label]="'Play: ' + music.name"
                (click)="play.emit(music)"
              >
                Play
              </button>
              <button
                type="button"
                class="secondary small"
                [attr.aria-label]="'Save: ' + music.name"
                [attr.aria-pressed]="store.isSaved(music.id)"
                (click)="toggleSaved(music)"
              >
                {{ store.isSaved(music.id) ? 'Saved' : 'Save' }}
              </button>
            </span>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host,
    form {
      display: grid;
      gap: 0.75rem;
    }
    .box {
      display: flex;
      gap: 0.5rem;
    }
    input[type='search'] {
      flex: 1;
      min-width: 0; /* lets the box shrink on a narrow phone */
    }
    fieldset {
      display: flex;
      gap: 1rem;
      padding: 0;
      border: 0;
    }
    [role='status']:empty {
      display: none;
    }
    .name {
      overflow-wrap: anywhere;
    }
    .name .muted {
      display: block;
      font-size: 0.875rem;
    }
  `,
})
export class MusicSearch {
  protected readonly store = inject(MusicStore);
  readonly play = output<Music>();

  readonly #typed = signal<Search>({ text: '', kind: 'video' });
  /**
   * What was searched last. It only changes on Search and not on every key, because
   * YouTube allows 100 searches a day for the whole site.
   */
  readonly #search = signal<Search | null>(null);

  protected readonly searchForm = form(
    this.#typed,
    (search) => {
      requiredText(search.text, 'Type the name of a song or an artist.');
      maxLength(search.text, 100, { message: 'Use at most 100 characters.' });
    },
    {
      submission: {
        action: async (submitted) => {
          const { text, kind } = submitted().value();
          this.#notSaved.set(false);
          this.#search.set({ text: text.trim(), kind });
          return undefined;
        },
        onInvalid: (submitted) => submitted().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  protected readonly found = httpResource(
    () => {
      const search = this.#search();
      // Small letters, so "Lofi" and "lofi" are one search for the server's memory.
      return search === null
        ? undefined
        : { url: '/api/music', params: { q: search.text.toLowerCase(), kind: search.kind } };
    },
    { parse: parseFoundMusic },
  );

  readonly #notSaved = signal(false);

  protected readonly status = computed(() => {
    const search = this.#search();
    if (search === null) {
      return '';
    }
    if (this.found.isLoading()) {
      return 'Searching…';
    }
    if (!this.found.hasValue()) {
      return ''; // the problem has its own message
    }
    const count = this.found.value().length;
    return count === 0
      ? `Nothing found for "${search.text}". Try fewer or other words.`
      : `${count} ${count === 1 ? 'result' : 'results'} for "${search.text}".`;
  });

  protected readonly problem = computed(() => {
    if (this.#notSaved()) {
      return "Your browser couldn't save this, so it will be back to before after a reload.";
    }
    const error = this.found.error();
    if (error === undefined) {
      return null;
    }
    return error instanceof HttpErrorResponse && error.status === 429
      ? "Today's searches are used up. Your saved music and the study music still play."
      : "The search didn't work. Check your connection and try again in a moment.";
  });

  protected readonly showErrors = showErrors;

  protected toggleSaved(music: FoundMusic): void {
    const stored = this.store.isSaved(music.id)
      ? this.store.remove(music.id)
      : this.store.add(music);
    this.#notSaved.set(!stored);
  }
}
