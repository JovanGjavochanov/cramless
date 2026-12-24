import { Component, input } from '@angular/core';

export type GameName =
  'wordle' | 'connections' | 'krillion' | 'nerdle' | 'worldle' | 'bandle' | 'chess';

/**
 * A small drawing of what each game looks like: our own, not the sites' logos.
 * It plays the game's typical movement once when the box around it (an <li>)
 * is hovered or focused: tiles flip, bars bounce, the pawn steps forward.
 * It's only decoration, so screen readers skip it.
 */
@Component({
  selector: 'app-game-picture',
  template: `
    <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true">
      @switch (name()) {
        @case ('wordle') {
          <rect width="48" height="48" rx="10" fill="#121213" />
          @for (color of wordleTiles; track $index) {
            <rect
              [attr.x]="7 + 12 * ($index % 3)"
              [attr.y]="7 + 12 * row($index)"
              width="10"
              height="10"
              rx="1"
              [attr.fill]="color"
              class="flip"
              [style.animation-delay.ms]="$index * 60"
            />
          }
        }
        @case ('connections') {
          <rect width="48" height="48" rx="10" fill="#efefe6" />
          @for (color of connectionsRows; track color) {
            <rect
              x="6"
              [attr.y]="6 + 9.3 * $index"
              width="36"
              height="8"
              rx="2"
              [attr.fill]="color"
              class="pop"
              [style.animation-delay.ms]="$index * 90"
            />
          }
        }
        @case ('krillion') {
          <rect width="48" height="48" rx="10" fill="#0b1a33" />
          <path d="M0 14V10A10 10 0 0 1 10 0h28a10 10 0 0 1 10 10v4z" fill="#5b7083" />
          <path d="M6 21h5M6 28h3M6 35h5M6 42h3" stroke="#4fd8f5" stroke-width="1.5" />
          <g class="dive" fill="none" stroke="#ff5a8a" stroke-linecap="round">
            <path d="M36 21c-9-3-16 1-16 7s6 9 11 7" stroke-width="5" />
            <path d="M36 20l6-3M36 21l6 1M25 30l3-2M27 32l2-3" stroke-width="1.5" />
            <circle cx="34" cy="20.5" r="1.2" fill="#0b1a33" stroke="none" />
          </g>
        }
        @case ('nerdle') {
          <rect width="48" height="48" rx="10" fill="#dcd9e2" />
          @for (tile of nerdleTiles; track tile.sign) {
            <g class="flip" [style.animation-delay.ms]="$index * 110">
              <rect
                [attr.x]="7 + 18 * ($index % 2)"
                [attr.y]="$index < 2 ? 7 : 25"
                width="16"
                height="16"
                rx="2"
                [attr.fill]="tile.color"
              />
              <path
                [attr.d]="tile.sign"
                stroke="#ffffff"
                stroke-width="2.5"
                stroke-linecap="round"
              />
            </g>
          }
        }
        @case ('worldle') {
          <rect width="48" height="48" rx="10" fill="#d6e8fb" />
          <circle cx="24" cy="24" r="16" fill="#2f9e6e" />
          <g fill="none" stroke="#d6e8fb" stroke-width="2">
            <path d="M8 24h32M11 15.5q13 5 26 0M11 32.5q13-5 26 0" />
            <ellipse cx="24" cy="24" rx="7" ry="16" class="turn" />
          </g>
        }
        @case ('bandle') {
          <rect width="48" height="48" rx="10" fill="#12204a" />
          @for (height of bandleBars; track $index) {
            <rect
              [attr.x]="8 + 7 * $index"
              [attr.y]="39 - height"
              width="4.5"
              [attr.height]="height"
              rx="2"
              fill="#ffc83d"
              class="bounce"
              [style.animation-delay.ms]="$index * 80"
            />
          }
        }
        @case ('chess') {
          <rect width="48" height="48" rx="10" fill="#b58863" />
          <path
            d="M24 0h14a10 10 0 0 1 10 10v14H24zM24 24v24H10A10 10 0 0 1 0 38V24z"
            fill="#f0d9b5"
          />
          <path
            d="M24 9a6 6 0 0 0-4 10.5l-2 2.5h3c0 6-2 9-5 12v5h16v-5c-3-3-5-6-5-12h3l-2-2.5A6 6 0 0 0 24 9z"
            fill="#1f2937"
            class="step"
          />
        }
      }
    </svg>
  `,
  styles: `
    svg {
      display: block;
    }
    /* Each shape moves around its own middle, not the middle of the picture. */
    .flip,
    .pop,
    .turn,
    .bounce,
    .step,
    .dive {
      transform-box: fill-box;
      transform-origin: center;
    }
    .bounce {
      transform-origin: bottom;
    }
    @media (prefers-reduced-motion: no-preference) {
      :host-context(li:hover) .flip,
      :host-context(li:focus-within) .flip {
        animation: flip 450ms ease-in-out;
      }
      :host-context(li:hover) .pop,
      :host-context(li:focus-within) .pop {
        animation: pop 350ms ease-out;
      }
      :host-context(li:hover) .turn,
      :host-context(li:focus-within) .turn {
        animation: turn 900ms ease-in-out;
      }
      :host-context(li:hover) .bounce,
      :host-context(li:focus-within) .bounce {
        animation: bounce 600ms ease-in-out;
      }
      :host-context(li:hover) .step,
      :host-context(li:focus-within) .step {
        animation: step 600ms ease-in-out;
      }
      :host-context(li:hover) .dive,
      :host-context(li:focus-within) .dive {
        animation: dive 900ms ease-in-out;
      }
    }
    @keyframes flip {
      50% {
        transform: scaleY(0);
      }
    }
    @keyframes pop {
      50% {
        transform: scale(1.1);
      }
    }
    @keyframes turn {
      50% {
        transform: scaleX(-1);
      }
    }
    @keyframes bounce {
      35% {
        transform: scaleY(0.4);
      }
      70% {
        transform: scaleY(1.15);
      }
    }
    @keyframes dive {
      50% {
        transform: translateY(8px);
      }
    }
    @keyframes step {
      50% {
        transform: translateY(-6px);
      }
    }
  `,
})
export class GamePicture {
  readonly name = input.required<GameName>();

  // Three guesses, top to bottom: grey is wrong, yellow misplaced, green right.
  protected readonly wordleTiles = [
    ...['#565758', '#b59f3b', '#565758'],
    ...['#b59f3b', '#565758', '#538d4e'],
    ...['#538d4e', '#538d4e', '#538d4e'],
  ];
  protected readonly connectionsRows = ['#f9df6d', '#a0c35a', '#b0c4ef', '#ba81c5'];
  /** The signs +, −, × and =, drawn as lines. */
  protected readonly nerdleTiles = [
    { color: '#398874', sign: 'M11 15h8M15 11v8' },
    { color: '#820458', sign: 'M29 15h8' },
    { color: '#161803', sign: 'M12 30l6 6M18 30l-6 6' },
    { color: '#398874', sign: 'M29 30.5h8M29 35.5h8' },
  ];
  protected readonly bandleBars = [12, 22, 30, 24, 16];

  protected row(index: number): number {
    return Math.floor(index / 3);
  }
}
