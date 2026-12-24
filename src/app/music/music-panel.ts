import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { DomSanitizer } from '@angular/platform-browser';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import { Music, readMusicLink, STUDY_MUSIC } from './music';
import { EMPTY_MUSIC_FORM, musicSchema } from './music-form';
import { MusicStore } from './music-store';

/** The player, the music to choose from, and the form for adding your own. */
@Component({
  selector: 'app-music-panel',
  imports: [FormField, FormRoot, FieldErrors],
  template: `
    <h2 #heading tabindex="-1">Music</h2>

    <!-- A list of one or none: @for makes a new iframe for other music. Changing the
         address of the old one would add a step to the browser's Back button. -->
    @for (player of players(); track player.url) {
      <div class="player">
        <iframe
          [class.youtube]="player.service === 'YouTube'"
          [src]="player.src"
          [title]="player.service + ' player: ' + player.name"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        ></iframe>
        <p class="hint">
          @if (player.service === 'YouTube') {
            Press play in the player. YouTube stops when you hide the music.
          } @else {
            Press play in the player. Spotify plays only previews unless you're signed in to it in
            this browser.
          }
        </p>
        <div class="actions">
          <a class="button secondary small" [href]="player.url" target="_blank" rel="noopener"
            >Open in {{ player.service
            }}<span class="visually-hidden"> (opens in a new tab)</span></a
          >
          <button type="button" class="secondary small" (click)="stop()">Close the player</button>
        </div>
      </div>
    } @empty {
      <p class="hint">
        Choose something to play. It keeps playing while you use Cramless. The player comes from
        Spotify or YouTube, and loads only when you choose.
      </p>
    }

    <h3 id="study-music">For studying</h3>
    <ul class="choices" aria-labelledby="study-music">
      @for (music of studyMusic; track music.url) {
        <li>
          <button
            type="button"
            class="secondary small"
            [attr.aria-pressed]="music.url === store.current()?.url"
            (click)="store.play(music)"
          >
            {{ music.name }}
          </button>
        </li>
      }
    </ul>

    @if (store.saved().length > 0) {
      <h3 id="own-music">Your music</h3>
      <ul class="rows" aria-labelledby="own-music">
        @for (music of store.saved(); track music.url) {
          <li>
            <span class="name">{{ music.name }}</span>
            <span class="actions">
              <button
                type="button"
                class="secondary small"
                [attr.aria-label]="'Choose: ' + music.name"
                [attr.aria-pressed]="music.url === store.current()?.url"
                (click)="store.play(music)"
              >
                Choose
              </button>
              <button
                type="button"
                class="secondary small"
                [attr.aria-label]="'Remove: ' + music.name"
                (click)="remove(music)"
              >
                Remove
              </button>
            </span>
          </li>
        }
      </ul>
    }

    <details>
      <summary>Add your own</summary>
      <form class="form" [formRoot]="musicForm">
        <div class="field">
          <label for="music-link">Spotify or YouTube link</label>
          <input
            id="music-link"
            type="url"
            autocomplete="off"
            [formField]="musicForm.link"
            aria-describedby="music-link-hint music-link-errors"
            [attr.aria-invalid]="showErrors(musicForm.link())"
          />
          <p id="music-link-hint" class="hint">
            In Spotify, YouTube or YouTube Music, press Share and copy the link.
          </p>
          <app-field-errors id="music-link-errors" [state]="musicForm.link()" />
        </div>
        <div class="field">
          <label for="music-name">Name</label>
          <input
            id="music-name"
            type="text"
            autocomplete="off"
            [formField]="musicForm.name"
            aria-describedby="music-name-errors"
            [attr.aria-invalid]="showErrors(musicForm.name())"
          />
          <app-field-errors id="music-name-errors" [state]="musicForm.name()" />
        </div>
        <div class="actions">
          <button type="submit" class="small">Save music</button>
        </div>
      </form>
    </details>
    <!-- Always in the page, so screen readers announce it when the text changes. -->
    <p role="status">{{ status() }}</p>
  `,
  styles: `
    :host,
    .player {
      display: grid;
      gap: 0.75rem;
    }
    h3 {
      font-size: 0.9375rem;
    }
    iframe {
      width: 100%;
      height: 22rem; /* the size where Spotify also lists the songs */
      border: 0;
      border-radius: var(--radius);
    }
    .youtube {
      height: auto;
      min-height: 200px; /* the smallest player YouTube allows */
      aspect-ratio: 16 / 9;
    }
    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    [aria-pressed='true'] {
      color: var(--accent-text);
      border-color: currentColor;
    }
    .name {
      overflow-wrap: anywhere;
    }
    summary {
      font-weight: 600;
      cursor: pointer;
    }
    form {
      margin-top: 0.75rem;
    }
  `,
})
export class MusicPanel {
  protected readonly store = inject(MusicStore);
  readonly #sanitizer = inject(DomSanitizer);

  protected readonly studyMusic = STUDY_MUSIC;
  protected readonly showErrors = showErrors;
  protected readonly status = signal('');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly players = computed(() => {
    const music = this.store.current();
    const link = music === null ? null : readMusicLink(music.url);
    if (music === null || link === null) {
      return [];
    }
    // Angular blocks iframe addresses it doesn't know. This one is safe to allow:
    // readMusicLink built it from a fixed Spotify or YouTube address and a checked id.
    const src = this.#sanitizer.bypassSecurityTrustResourceUrl(link.embedUrl);
    return [{ name: music.name, url: link.url, service: link.service, src }];
  });

  readonly #model = signal(EMPTY_MUSIC_FORM);
  protected readonly musicForm = form(this.#model, musicSchema, {
    submission: {
      action: async (submitted) => {
        this.#add(submitted().value());
        return undefined;
      },
      onInvalid: (submitted) => {
        this.status.set('');
        submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
      },
    },
  });

  protected stop(): void {
    this.store.stop();
    this.heading().nativeElement.focus(); // the pressed button went away with the player
  }

  protected remove(music: Music): void {
    const saved = this.store.remove(music.url);
    this.status.set(saved ? `Removed ${music.name}.` : NOT_SAVED);
    this.heading().nativeElement.focus();
  }

  #add(value: { link: string; name: string }): void {
    const url = readMusicLink(value.link)?.url;
    if (url === undefined) {
      return; // the form's rules already refused it
    }
    const existing = this.store.saved().find((music) => music.url === url);
    if (existing !== undefined) {
      this.status.set(`You already saved this as ${existing.name}.`);
      return;
    }
    const name = value.name.trim();
    const saved = this.store.add({ name, url });
    this.musicForm().reset(EMPTY_MUSIC_FORM);
    this.status.set(saved ? `Saved ${name}.` : NOT_SAVED);
  }
}

const NOT_SAVED = "Your browser couldn't save this, so it will be back to before after a reload.";
