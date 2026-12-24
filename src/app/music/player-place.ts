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

/** Clockwise, starting where the player first appears. */
const CORNERS: readonly Place[] = [
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: 0, y: 0 },
  { x: 1, y: 0 },
];
export const START = CORNERS[0];

/** Free edge around the player, in pixels. Below it there's also room for the buttons. */
export const EDGE = 8;
export const BUTTONS = 56;

/** Widths of the video, in pixels. YouTube doesn't allow less than 200 × 200. */
const WIDTHS = [200, 280, 360, 480];
const MIN_HEIGHT = 200;
/** What the box adds around the video: the bar with the buttons, and the border. */
const BAR = 36;
const BORDER = 4;

/** Faster than this (pixels per millisecond) is a flick, slower is a drag. */
const FLICK_SPEED = 0.5;
/** Only the end of the movement counts, so stopping before letting go isn't a flick. */
const FLICK_TIME = 100;

const between0And1 = (value: number) => Math.min(Math.max(value, 0), 1);

/** The widths that fit on this screen. The smallest is always there. */
export function widthsFor(screen: Size): readonly number[] {
  return WIDTHS.filter((width, index) => {
    const height = Math.max((width * 9) / 16, MIN_HEIGHT) + BAR + BORDER;
    const fits =
      width + BORDER <= screen.width - 2 * EDGE && height <= screen.height - EDGE - BUTTONS;
    return index === 0 || fits;
  });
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

/** The corner after the nearest one, clockwise. */
export function nextCorner(place: Place): Place {
  const nearest = CORNERS.findIndex(
    ({ x, y }) => x === Math.round(place.x) && y === Math.round(place.y),
  );
  return CORNERS[(nearest + 1) % CORNERS.length];
}
