import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../shared/icon';
import { MusicPanel } from './music-panel';
import { MusicStore } from './music-store';
import { PlayerBar } from './player-bar';
import { Size, START, widthsFor } from './player-place';

/**
 * The Music button in the corner of every page, and the panel it opens. It's part of
 * the app's shell and not of a page, so the music keeps playing while pages change.
 *
 * Closing the panel while music plays leaves a small player on the screen: YouTube
 * doesn't allow playing from a hidden one. The small one can be moved and resized.
 */
@Component({
  selector: 'app-music-dock',
  imports: [Icon, MusicPanel, PlayerBar],
  host: { '(keydown.escape)': 'close()', '(window:resize)': 'screen.set(screenSize())' },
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
        #panel
        id="music-panel"
        class="panel card"
        [class.small]="small()"
        [class.dragging]="dragging()"
        [style.--x]="place().x"
        [style.--y]="place().y"
        [style.--video-width.px]="width()"
        [hidden]="!open() && !small()"
      >
        @if (small()) {
          <app-player-bar
            [box]="panel"
            [screen]="screen()"
            [sizes]="widths().length"
            [(place)]="place"
            [(size)]="size"
            [(dragging)]="dragging"
          />
        }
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
    /* --x and --y go from 0 to 1 (see Place). At 0 the left edge of the player is at the
       left of the screen, at 1 its right edge is at the right: translate moves it back by
       that part of its own size. 8px and 56px are EDGE and BUTTONS in player-place.ts. */
    .panel.small {
      position: fixed;
      left: calc(8px + var(--x) * (100% - 16px));
      top: calc(8px + var(--y) * (100% - 64px));
      translate: calc(var(--x) * -100%) calc(var(--y) * -100%);
      gap: 0;
      width: calc(var(--video-width) + 4px); /* and the border */
      max-height: none;
      overflow: hidden;
    }
    /* Slides to the edge after a flick, but follows the finger at once. */
    @media (prefers-reduced-motion: no-preference) {
      .panel.small:not(.dragging) {
        transition:
          left 250ms ease-out,
          top 250ms ease-out,
          translate 250ms ease-out;
      }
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

  // Kept here and not in the bar, so a player that was moved is still there the next time.
  protected readonly place = signal(START);
  protected readonly size = signal(0);
  protected readonly dragging = signal(false);
  protected readonly screen = signal(this.screenSize());
  protected readonly widths = computed(() => widthsFor(this.screen()));
  protected readonly width = computed(
    () => this.widths()[Math.min(this.size(), this.widths().length - 1)],
  );

  private readonly toggle = viewChild.required<ElementRef<HTMLElement>>('toggle');

  protected screenSize(): Size {
    // clientWidth leaves out the scrollbar.
    return { width: document.documentElement.clientWidth, height: window.innerHeight };
  }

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
