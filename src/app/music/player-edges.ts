import { Component, input, model } from '@angular/core';
import { Box, Place, resizeBox, Size } from './player-place';

/** The eight places to grab: which edges move, and the mouse cursor that says so. */
const HANDLES = [
  { x: 0, y: -1, cursor: 'ns-resize' },
  { x: 0, y: 1, cursor: 'ns-resize' },
  { x: -1, y: 0, cursor: 'ew-resize' },
  { x: 1, y: 0, cursor: 'ew-resize' },
  { x: -1, y: -1, cursor: 'nwse-resize' },
  { x: 1, y: 1, cursor: 'nwse-resize' },
  { x: 1, y: -1, cursor: 'nesw-resize' },
  { x: -1, y: 1, cursor: 'nesw-resize' },
] as const;
type Handle = (typeof HANDLES)[number];

/**
 * Lets a mouse resize the small player by its edges and corners, like a window. The
 * edges are invisible and lie around the video, because nothing may cover it.
 * A finger can't hit them, so phones don't get them. The keyboard has the bar's buttons.
 */
@Component({
  selector: 'app-player-edges',
  host: { 'aria-hidden': 'true' },
  template: `
    @for (handle of handles; track $index) {
      <div
        [class.left]="handle.x === -1"
        [class.right]="handle.x === 1"
        [class.top]="handle.y === -1"
        [class.bottom]="handle.y === 1"
        [style.cursor]="handle.cursor"
        (pointerdown)="start($event)"
        (pointermove)="drag($event, handle)"
        (pointerup)="end()"
        (pointercancel)="end()"
      ></div>
    }
  `,
  styles: `
    :host {
      display: none;
    }
    @media (hover: hover) and (pointer: fine) {
      :host {
        display: contents;
      }
    }
    /* From 8px outside the box up to the video: only the red border is under it. */
    div {
      position: absolute;
      inset: 0;
      touch-action: none;
    }
    .left {
      right: auto;
      left: -10px;
      width: 10px;
    }
    .right {
      left: auto;
      right: -10px;
      width: 10px;
    }
    .top {
      top: -10px;
      bottom: auto;
      height: 10px;
    }
    .bottom {
      top: auto;
      bottom: -10px;
      height: 10px;
    }
  `,
})
export class PlayerEdges {
  /** The element that changes size. */
  readonly box = input.required<HTMLElement>();
  readonly screen = input.required<Size>();

  readonly place = model.required<Place>();
  readonly size = model.required<Size>();
  readonly sliding = model.required<boolean>();

  protected readonly handles = HANDLES;

  /** Where the mouse and the box were when it began, or null when nothing is pressed. */
  #from: { readonly x: number; readonly y: number; readonly box: Box } | null = null;

  protected start(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault(); // no selected text while the mouse moves over the page
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.sliding.set(false);
    const { left, top, right, bottom } = this.box().getBoundingClientRect();
    this.#from = { x: event.clientX, y: event.clientY, box: { left, top, right, bottom } };
  }

  protected drag(event: PointerEvent, handle: Handle): void {
    if (this.#from !== null) {
      const dx = event.clientX - this.#from.x;
      const dy = event.clientY - this.#from.y;
      const { place, size } = resizeBox(this.#from.box, handle, dx, dy, this.screen());
      this.place.set(place);
      this.size.set(size);
    }
  }

  protected end(): void {
    this.#from = null;
  }
}
