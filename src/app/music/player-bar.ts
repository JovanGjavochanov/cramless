import { Component, computed, input, model } from '@angular/core';
import { Icon } from '../shared/icon';
import { letGo, moveBy, nextCorner, Place, Sample, Size } from './player-place';

/** Moving less than this (pixels) is a click with an unsteady hand, not a drag. */
const CLICK_DISTANCE = 5;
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
 *
 * Dragging also has two other ways: the arrow keys, and a click for the next corner.
 */
@Component({
  selector: 'app-player-bar',
  imports: [Icon],
  template: `
    <button
      type="button"
      class="move"
      aria-label="Move the player to the next corner, or use the arrow keys"
      (pointerdown)="start($event)"
      (pointermove)="drag($event)"
      (pointerup)="end($event)"
      (pointercancel)="cancel()"
      (keydown)="key($event)"
      (click)="click($event)"
    >
      <app-icon name="move" />
      Move
    </button>
    <!-- aria-disabled and not disabled: a disabled button would lose the keyboard focus. -->
    <button
      type="button"
      aria-label="Smaller player"
      [attr.aria-disabled]="current() === 0"
      (click)="resize(-1)"
    >
      <app-icon name="minus" />
    </button>
    <button
      type="button"
      aria-label="Bigger player"
      [attr.aria-disabled]="current() === sizes() - 1"
      (click)="resize(1)"
    >
      <app-icon name="plus" />
    </button>
  `,
  styles: `
    :host {
      display: flex;
      height: 36px; /* BAR in player-place.ts */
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
  /** How many sizes fit on the screen. */
  readonly sizes = input.required<number>();

  readonly place = model.required<Place>();
  readonly size = model.required<number>();
  readonly dragging = model.required<boolean>();

  // A smaller screen can have fewer sizes than the one chosen before.
  protected readonly current = computed(() => Math.min(this.size(), this.sizes() - 1));

  /** Where the drag began, or null when nothing is pressed. */
  #from: { readonly place: Place; readonly x: number; readonly y: number } | null = null;
  #samples: Sample[] = [];
  #dragged = false;

  protected start(event: PointerEvent): void {
    if (event.button !== 0) {
      return; // only the left mouse button or a finger
    }
    // All movement now comes here, even over the video, which would keep it for itself.
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.#from = { place: this.place(), x: event.clientX, y: event.clientY };
    this.#samples = [];
    this.#dragged = false;
    this.#remember(event);
  }

  protected drag(event: PointerEvent): void {
    if (this.#from === null) {
      return;
    }
    this.#remember(event);
    const dx = event.clientX - this.#from.x;
    const dy = event.clientY - this.#from.y;
    if (this.#dragged || Math.hypot(dx, dy) >= CLICK_DISTANCE) {
      this.#dragged = true;
      this.dragging.set(true);
      this.#move(this.#from.place, dx, dy);
    }
  }

  protected end(event: PointerEvent): void {
    if (this.#from !== null && this.#dragged) {
      this.#remember(event);
      this.place.set(letGo(this.place(), this.#samples));
    }
    this.cancel();
  }

  protected cancel(): void {
    this.#from = null;
    this.dragging.set(false);
  }

  protected key(event: KeyboardEvent): void {
    const step = KEYS[event.key];
    if (step) {
      event.preventDefault(); // the arrows would scroll the page
      this.#move(this.place(), ...step);
    }
  }

  protected click(event: MouseEvent): void {
    // The browser also sends a click after a drag. From the keyboard, detail is 0.
    if (event.detail === 0 || !this.#dragged) {
      this.place.update(nextCorner);
    }
  }

  protected resize(by: 1 | -1): void {
    this.size.set(Math.min(Math.max(this.current() + by, 0), this.sizes() - 1));
  }

  #move(from: Place, dx: number, dy: number): void {
    const { offsetWidth: width, offsetHeight: height } = this.box();
    this.place.set(moveBy(from, dx, dy, { width, height }, this.screen()));
  }

  #remember(event: PointerEvent): void {
    this.#samples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
  }
}
