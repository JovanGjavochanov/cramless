import { Component, computed, ElementRef, inject, input, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Music, playerUrl, STUDY_MUSIC, youTubeUrl } from './music';
import { Icon } from '../shared/icon';
import { MusicSearch } from './music-search';
import { MusicStore } from './music-store';

/** The player, the search, and the music to choose from. `small` shows only the player. */
@Component({
  selector: 'app-music-panel',
  imports: [Icon, MusicSearch],
  host: { '[class.small]': 'small()' },
  template: `
    <h2 #heading tabindex="-1" [class.visually-hidden]="small()">
      <app-icon name="music" />
      Music
    </h2>

    <!-- A list of one or none: @for makes a new iframe for other music. Changing the
         address of the old one would add a step to the browser's Back button. -->
    @for (player of players(); track player.id) {
      <iframe
        [src]="player.src"
        [title]="'YouTube player: ' + player.name"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      ></iframe>
      @if (!small()) {
        <div class="actions">
          <button type="button" class="secondary small" (click)="stop()">Stop the music</button>
          <a class="button secondary small" [href]="player.page" target="_blank" rel="noopener"
            >Open in YouTube<span class="visually-hidden"> (opens in a new tab)</span></a
          >
        </div>
      }
    }

    <!-- Hidden and not removed, so a search is still there when the panel opens again. -->
    <div class="choose" [hidden]="small()">
      <app-music-search (play)="play($event)" />

      @if (store.saved().length > 0) {
        <h3 id="own-music">Your music</h3>
        <ul class="rows" aria-labelledby="own-music">
          @for (music of store.saved(); track music.id) {
            <li>
              <span class="name">{{ music.name }}</span>
              <span class="actions">
                <button
                  type="button"
                  class="small"
                  [attr.aria-label]="'Play: ' + music.name"
                  (click)="play(music)"
                >
                  Play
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

      <h3 id="study-music">For studying</h3>
      <ul class="chips" aria-labelledby="study-music">
        @for (music of studyMusic; track music.id) {
          <li>
            <button
              type="button"
              class="secondary small"
              [attr.aria-pressed]="music.id === store.current()?.id"
              (click)="play(music)"
            >
              {{ music.name }}
            </button>
          </li>
        }
      </ul>

      <!-- YouTube asks sites that use its search to link to both. -->
      <p class="hint">
        The music comes from YouTube:
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener"
          >terms<span class="visually-hidden"> of YouTube (opens in a new tab)</span></a
        >,
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener"
          >privacy<span class="visually-hidden"> policy of Google (opens in a new tab)</span></a
        >.
      </p>
    </div>
  `,
  styles: `
    :host,
    .choose {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0.75rem;
    }
    :host {
      padding: 0 1.125rem 1.125rem;
    }
    :host(.small) {
      grid-template-rows: minmax(0, 1fr);
      padding: 0;
    }
    h2 {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0 -1.125rem; /* over the padding, up to the panel's edge */
      padding: 0.625rem 1.125rem;
      color: white;
      background: var(--accent);
    }
    h2:focus-visible {
      outline-color: white;
      outline-offset: -5px;
    }
    .choose[hidden] {
      display: none;
    }
    h3 {
      font-size: 0.9375rem;
    }
    iframe {
      width: 100%;
      min-height: 200px; /* the smallest player YouTube allows */
      aspect-ratio: 16 / 9;
      border: 0;
      border-radius: var(--radius-small);
    }
    /* The dock gives the small player its size. */
    :host(.small) iframe {
      height: 100%;
      aspect-ratio: auto;
      border-radius: 0 0 calc(var(--radius) - 2px) calc(var(--radius) - 2px);
    }
    .chips {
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
  `,
})
export class MusicPanel {
  protected readonly store = inject(MusicStore);
  readonly #sanitizer = inject(DomSanitizer);

  readonly small = input(false);

  protected readonly studyMusic = STUDY_MUSIC;
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly players = computed(() => {
    const music = this.store.current();
    if (music === null) {
      return [];
    }
    // Angular blocks iframe addresses it doesn't know. This one is safe to allow:
    // playerUrl builds it from YouTube's fixed address and an id that was checked.
    const src = this.#sanitizer.bypassSecurityTrustResourceUrl(playerUrl(music));
    return [{ id: music.id, name: music.name, page: youTubeUrl(music), src }];
  });

  protected play(music: Music): void {
    this.store.play(music);
    this.#toTop(); // the player is above the list, and may be scrolled out of view
  }

  protected stop(): void {
    this.store.stop();
    this.#toTop(); // the pressed button went away with the player
  }

  protected remove(music: Music): void {
    this.store.remove(music.id);
    this.#toTop();
  }

  /** Focusing the heading also scrolls to it. */
  #toTop(): void {
    this.heading().nativeElement.focus();
  }
}
