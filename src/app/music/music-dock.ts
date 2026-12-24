import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../shared/icon';
import { MusicPanel } from './music-panel';
import { MusicStore } from './music-store';

/**
 * The Music button in the corner of every page, and the panel it opens. It's part of
 * the app's shell and not of a page, so the music keeps playing while pages change.
 *
 * Closing the panel while music plays leaves a small player on the screen: YouTube
 * doesn't allow playing from a hidden one.
 */
@Component({
  selector: 'app-music-dock',
  imports: [Icon, MusicPanel],
  host: { '(keydown.escape)': 'close()' },
  template: `
    <aside aria-label="Music">
      <div class="buttons">
        @if (small()) {
          <button type="button" class="secondary" (click)="stop()">Stop</button>
        }
        <button
          #toggle
          type="button"
          class="secondary"
          aria-controls="music-panel"
          [attr.aria-expanded]="open()"
          (click)="open() ? close() : open.set(true)"
        >
          <app-icon name="music" />
          {{ open() ? 'Close music' : 'Music' }}
        </button>
      </div>
      <div
        id="music-panel"
        class="panel card"
        [class.small]="small()"
        [hidden]="!open() && !small()"
      >
        <!-- Downloaded the first time it's opened, so it doesn't slow down the first page. -->
        @defer (when open()) {
          <app-music-panel [small]="small()" />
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
    .buttons {
      display: flex;
      gap: 0.5rem;
    }
    button {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.75rem;
      box-shadow: 0 2px 8px rgb(15 23 42 / 0.2);
    }
    .panel {
      width: min(23rem, calc(100vw - 2rem));
      /* As high as a phone allows, but not the whole side of a computer screen. */
      max-height: min(calc(100dvh - 4.5rem), 42rem);
      overflow-y: auto;
      padding: 0; /* the panel's red header goes up to the edge */
      /* The page behind it has cards in the same colour, so it needs a clear edge. */
      border: 2px solid var(--accent);
      box-shadow: 0 8px 32px rgb(0 0 0 / 0.45);
    }
    .panel > p {
      margin: 1.125rem;
    }
    .panel.small {
      width: 15rem;
    }
    .panel[hidden] {
      display: none; /* .card sets its own display, which would win over the attribute */
    }
  `,
})
export class MusicDock {
  readonly #music = inject(MusicStore);

  protected readonly open = signal(false);
  protected readonly small = computed(() => !this.open() && this.#music.current() !== null);
  private readonly toggle = viewChild.required<ElementRef<HTMLElement>>('toggle');

  protected close(): void {
    if (this.open()) {
      this.open.set(false);
      this.#focusToggle(); // Escape can come from inside the panel
    }
  }

  protected stop(): void {
    this.#music.stop();
    this.#focusToggle(); // the pressed button goes away
  }

  #focusToggle(): void {
    this.toggle().nativeElement.focus();
  }
}
