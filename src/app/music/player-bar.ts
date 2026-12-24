import { Component, computed, input, model } from '@angular/core';
import { Icon } from '../shared/icon';
import { letGo, moveBy, nextSize, Place, Sample, Size } from './player-place';

/** One press of an arrow key moves the player this many pixels. */
const KEY_STEP = 40;
const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

/**
 * The bar above the small player: drag or flick it to move the player, and make it
 * smaller or bigger. It's not on the video, because YouTube doesn't allow that.
 * The arrow keys move the player too. A click does nothing, so a wrong one is harmless.
 */
@Component({
  selector: 'app-player-bar',
  imports: [Icon],
  template: `
    <button
      type="button"
      class="move"
      aria-label="Move the player with the arrow keys"
      (pointerdown)="start($event)"
      (pointermove)="drag($event)"
      (pointerup)="end($event)"
      (pointercancel)="cancel()"
      (keydown)="key($event)"
    >
      <app-icon name="move" />
      Move
    </button>
    <!-- aria-disabled and not disabled: a disabled button would lose the keyboard focus. -->
    <button
      type="button"
      aria-label="Smaller player"
      [attr.aria-disabled]="smaller() === null"
      (click)="resize(smaller())"
    >
      <app-icon name="minus" />
    </button>
    <button
      type="button"
      aria-label="Bigger player"
      [attr.aria-disabled]="bigger() === null"
      (click)="resize(bigger())"
    >
      <app-icon name="plus" />
    </button>
  `,
  styles: `
    :host {
      display: flex;
      height: 36px; /* BAR in player-place.ts */
      overflow: hidden; /* rounds the buttons at the ends */
      border-radius: calc(var(--radius) - 2px) calc(var(--radius) - 2px) 0 0;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.375rem;
      min-width: 2.75rem;
      padding: 0;
      font-size: 0.875rem;
      border: 0;
      border-radius: 0;
    }
    button:focus-visible {
      outline-color: white;
      outline-offset: -4px;
    }
    [aria-disabled='true'] {
      opacity: 0.45;
      cursor: default;
    }
    .move {
      flex: 1;
      cursor: grab;
      touch-action: none; /* the finger moves the player and doesn't scroll the page */
      user-select: none;
    }
    .move:active {
      cursor: grabbing;
    }
  `,
})
export class PlayerBar {
  /** The element that moves, to know how much free space there is around it. */
  readonly box = input.required<HTMLElement>();
  readonly screen = input.required<Size>();

  readonly place = model.required<Place>();
  readonly size = model.required<Size>();
  /** Whether the player slides to its new place, or is there at once. */
  readonly sliding = model.required<boolean>();

  protected readonly smaller = computed(() => nextSize(this.size(), -1, this.screen()));
  protected readonly bigger = computed(() => nextSize(this.size(), 1, this.screen()));

  /** Where the drag began, or null when nothing is pressed. */
  #from: { readonly place: Place; readonly x: number; readonly y: number } | null = null;
  #samples: Sample[] = [];

  protected start(event: PointerEvent): void {
    if (event.button !== 0) {
      return; // only the left mouse button or a finger
    }
    // All movement now comes here, even over the video, which would keep it for itself.
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.#from = { place: this.place(), x: event.clientX, y: event.clientY };
    this.#samples = [];
    this.sliding.set(false); // it has to follow the finger at once
    this.#remember(event);
  }

  protected drag(event: PointerEvent): void {
    if (this.#from !== null) {
      this.#remember(event);
      this.#move(this.#from.place, event.clientX - this.#from.x, event.clientY - this.#from.y);
    }
  }

  protected end(event: PointerEvent): void {
    if (this.#from !== null) {
      this.#remember(event);
      this.sliding.set(true);
      this.place.set(letGo(this.place(), this.#samples));
    }
    this.cancel();
  }

  protected cancel(): void {
    this.#from = null;
  }

  protected key(event: KeyboardEvent): void {
    const step = KEYS[event.key];
    if (step) {
      event.preventDefault(); // the arrows would scroll the page
      this.sliding.set(true);
      this.#move(this.place(), ...step);
    }
  }

  protected resize(size: Size | null): void {
    if (size !== null) {
      this.sliding.set(false);
      this.size.set(size);
    }
  }

  #move(from: Place, dx: number, dy: number): void {
    const { offsetWidth: width, offsetHeight: height } = this.box();
    this.place.set(moveBy(from, dx, dy, { width, height }, this.screen()));
  }

  #remember(event: PointerEvent): void {
    this.#samples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
  }
}
