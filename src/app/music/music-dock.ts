import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../shared/icon';
import { MusicPanel } from './music-panel';
import { MusicStore } from './music-store';
import { PlayerBar } from './player-bar';
import { PlayerEdges } from './player-edges';
import { Size, START_PLACE, START_SIZE } from './player-place';

/**
 * The Music button in the corner of every page, and the panel it opens. It's part of
 * the app's shell and not of a page, so the music keeps playing while pages change.
 *
 * Closing the panel while music plays leaves a small player on the screen: YouTube
 * doesn't allow playing from a hidden one. The small one can be moved and resized.
 */
@Component({
  selector: 'app-music-dock',
  imports: [Icon, MusicPanel, PlayerBar, PlayerEdges],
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
      <!-- Measured again before every drag: a page with a scrollbar has less width. -->
      <div class="area" [class.small]="small()" (pointerdown)="screen.set(screenSize())">
        <div
          #panel
          id="music-panel"
          class="panel card"
          [class.small]="small()"
          [class.sliding]="sliding()"
          [style.--x]="place().x"
          [style.--y]="place().y"
          [style.--video-width.px]="size().width"
          [style.--video-height.px]="size().height"
          [hidden]="!open() && !small()"
        >
          @if (small()) {
            <app-player-bar
              [box]="panel"
              [screen]="screen()"
              [(place)]="place"
              [(size)]="size"
              [(sliding)]="sliding"
            />
            <app-player-edges
              [box]="panel"
              [screen]="screen()"
              [(place)]="place"
              [(size)]="size"
              [(sliding)]="sliding"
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
    /* Where the small player can be: the screen without a thin edge, and without the
       buttons below. 8px and 56px are EDGE and BUTTONS in player-place.ts. */
    .area.small {
      position: fixed;
      inset: 8px 8px 56px;
      container-type: size; /* 100cqw and 100cqh below are the size of this area */
      pointer-events: none; /* the page behind it still gets the clicks */
    }
    /* --x and --y go from 0 to 1 (see Place): the part of the free space before it.
       Only translate changes when it moves. The graphics chip can do that alone, without
       a new layout of the page, so it's smooth on a phone too. */
    .panel.small {
      --width: min(var(--video-width) + 4px, 100cqw); /* the video and the border */
      --height: min(var(--video-height) + 40px, 100cqh); /* and the bar */
      position: absolute;
      grid-template-rows: auto minmax(0, 1fr);
      align-content: stretch;
      gap: 0;
      width: var(--width);
      height: var(--height);
      max-height: none;
      overflow: visible; /* the edges to grab are around it */
      pointer-events: auto;
      translate: calc(var(--x) * (100cqw - var(--width))) calc(var(--y) * (100cqh - var(--height)));
      will-change: translate;
    }
    /* Fast at first and slow at the end, like something that was thrown. It also slides
       with "reduced motion" on: the user makes this movement, it doesn't start by itself. */
    .panel.sliding {
      transition: translate 350ms cubic-bezier(0.2, 0.8, 0.2, 1);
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
  protected readonly place = signal(START_PLACE);
  protected readonly size = signal(START_SIZE);
  protected readonly sliding = signal(false);
  protected readonly screen = signal(this.screenSize());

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
