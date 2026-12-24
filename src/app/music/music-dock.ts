import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../shared/icon';
import { readMusicLink } from './music';
import { MusicPanel } from './music-panel';
import { MusicStore } from './music-store';

/**
 * The Music button in the corner of every page, and the panel it opens. It's part of
 * the app's shell and not of a page, so the music keeps playing while pages change.
 */
@Component({
  selector: 'app-music-dock',
  imports: [Icon, MusicPanel],
  host: { '(keydown.escape)': 'hide()' },
  template: `
    <aside aria-label="Music">
      <button
        #toggle
        type="button"
        class="secondary toggle"
        aria-controls="music-panel"
        [attr.aria-expanded]="open()"
        (click)="open() ? hide() : open.set(true)"
      >
        <app-icon name="music" />
        {{ open() ? 'Hide music' : 'Music' }}
      </button>
      <!-- Hidden, not removed: a removed player would stop. -->
      <div id="music-panel" class="panel card" [hidden]="!open()">
        <!-- Downloaded the first time it's opened, so it doesn't slow down the first page. -->
        @defer (when open()) {
          <app-music-panel />
        } @loading {
          <p>Loading the player…</p>
        } @error {
          <p role="alert">The player didn't load. Check your connection and reload the page.</p>
        }
      </div>
    </aside>
  `,
  styles: `
    aside {
      position: fixed;
      right: 1rem;
      bottom: 0.5rem;
      z-index: 5;
      display: flex;
      flex-direction: column-reverse; /* the panel comes after the button, and above it */
      align-items: end;
      gap: 0.5rem;
    }
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.75rem;
      box-shadow: 0 2px 8px rgb(15 23 42 / 0.2);
    }
    .panel {
      width: min(23rem, calc(100vw - 2rem));
      max-height: calc(100dvh - 4.5rem);
      overflow-y: auto;
      box-shadow: 0 8px 24px rgb(15 23 42 / 0.25);
    }
    .panel[hidden] {
      display: none; /* .card sets its own display, which would win over the attribute */
    }
  `,
})
export class MusicDock {
  readonly #music = inject(MusicStore);

  protected readonly open = signal(false);
  private readonly toggle = viewChild.required<ElementRef<HTMLElement>>('toggle');

  /**
   * Spotify keeps playing. YouTube's rules don't allow playing from a player that
   * isn't on the screen, so that one stops.
   */
  protected hide(): void {
    if (!this.open()) {
      return;
    }
    const current = this.#music.current();
    if (current !== null && readMusicLink(current.url)?.service === 'YouTube') {
      this.#music.stop();
    }
    this.open.set(false);
    this.toggle().nativeElement.focus(); // Escape can come from inside the panel
  }
}
