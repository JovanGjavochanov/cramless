// Where the small player is on the screen and how big it is. Pure functions, no Angular.

/**
 * How far along the free space the player is, from 0 (left, top) to 1 (right, bottom).
 * Not pixels, so it stays on the screen when the phone is turned or the size changes.
 */
export interface Place {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A finger or mouse position at a moment (in milliseconds). */
export interface Sample {
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

/** The edges of the player on the screen, in pixels. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The player first appears in the bottom right corner. */
export const START_PLACE: Place = { x: 1, y: 1 };

/** Free edge around the player, in pixels. Below it there's also room for the buttons. */
const EDGE = 8;
const BUTTONS = 56;

/** The smallest video YouTube allows, in pixels. */
const MIN = 200;
export const START_SIZE: Size = { width: MIN, height: MIN };
/** The widths of the video that the plus and minus buttons go through. */
const WIDTHS = [MIN, 280, 360, 480];
/** What the box adds around the video: the bar with the buttons, and the border. */
const BAR = 36;
const BORDER = 4;

/** Faster than this (pixels per millisecond) is a flick, slower is a drag. */
const FLICK_SPEED = 0.5;
/** Only the end of the movement counts, so stopping before letting go isn't a flick. */
const FLICK_TIME = 100;

const between0And1 = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * The next size of the video for the plus (1) or minus (-1) button, in the shape of a
 * video. Null when there is no smaller one, or no bigger one that fits on the screen.
 */
export function nextSize(size: Size, by: 1 | -1, screen: Size): Size | null {
  const width =
    by === 1
      ? WIDTHS.find((width) => width > size.width)
      : WIDTHS.filter((width) => width < size.width).at(-1);
  if (width === undefined) {
    return null;
  }
  const height = Math.max((width * 9) / 16, MIN);
  const fits =
    width + BORDER <= screen.width - 2 * EDGE &&
    height + BAR + BORDER <= screen.height - EDGE - BUTTONS;
  return fits || by === -1 ? { width, height } : null;
}

/**
 * The size and place after dragging edges of the box by some pixels. `edges` says which:
 * x is -1 for the left edge and 1 for the right, y is -1 for the top and 1 for the bottom.
 */
export function resizeBox(
  box: Box,
  edges: Place,
  dx: number,
  dy: number,
  screen: Size,
): { readonly place: Place; readonly size: Size } {
  const x = resizeSide(box.left, box.right, edges.x, dx, MIN + BORDER, screen.width - EDGE);
  const y = resizeSide(
    box.top,
    box.bottom,
    edges.y,
    dy,
    MIN + BAR + BORDER,
    screen.height - BUTTONS,
  );
  return {
    place: { x: x.place, y: y.place },
    size: { width: x.length - BORDER, height: y.length - BAR - BORDER },
  };
}

/** One direction of resizeBox. Only the dragged edge moves, the other one stays. */
function resizeSide(
  start: number,
  end: number,
  edge: number,
  moved: number,
  min: number,
  limit: number,
): { readonly length: number; readonly place: number } {
  if (edge === -1) {
    start = Math.max(Math.min(start + moved, end - min), EDGE);
  } else if (edge === 1) {
    end = Math.min(Math.max(end + moved, start + min), limit);
  }
  const free = limit - EDGE - (end - start);
  return { length: end - start, place: free > 0 ? between0And1((start - EDGE) / free) : 0 };
}

/** The place after moving by some pixels. It can't leave the screen. */
export function moveBy(from: Place, dx: number, dy: number, box: Size, screen: Size): Place {
  // Math.max: without any free space there would be a division by zero.
  const freeX = Math.max(screen.width - 2 * EDGE - box.width, 1);
  const freeY = Math.max(screen.height - EDGE - BUTTONS - box.height, 1);
  return { x: between0And1(from.x + dx / freeX), y: between0And1(from.y + dy / freeY) };
}

/**
 * Where the player goes when it's let go. After a slow drag it stays. After a flick it
 * goes on to the edge in that direction, or to the corner when the flick was diagonal.
 */
export function letGo(place: Place, samples: readonly Sample[]): Place {
  const last = samples.at(-1);
  const first = samples.find((sample) => last && last.time - sample.time <= FLICK_TIME);
  if (!last || !first || last.time === first.time) {
    return place;
  }
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const distance = Math.hypot(dx, dy);
  if (distance / (last.time - first.time) < FLICK_SPEED) {
    return place;
  }
  // Nobody flicks perfectly straight: a direction counts from a third of the movement.
  const edge = (moved: number, stay: number) =>
    Math.abs(moved) < distance / 3 ? stay : moved > 0 ? 1 : 0;
  return { x: edge(dx, place.x), y: edge(dy, place.y) };
}
