import { letGo, moveBy, nextSize, resizeBox } from './player-place';

const PHONE = { width: 400, height: 800 };
const BOX = { width: 204, height: 240 };

describe('nextSize', () => {
  it('goes through the sizes that fit on the screen', () => {
    const small = { width: 200, height: 200 };
    const middle = { width: 280, height: 200 }; // 16:9 would be lower than YouTube allows
    const big = { width: 360, height: 202.5 };
    expect(nextSize(small, 1, PHONE)).toEqual(middle);
    expect(nextSize(middle, 1, PHONE)).toEqual(big);
    expect(nextSize(big, 1, PHONE)).toBeNull();
    expect(nextSize(big, 1, { width: 1440, height: 900 })).toEqual({ width: 480, height: 270 });
    expect(nextSize(big, 1, { width: 1440, height: 340 })).toBeNull();
    expect(nextSize(big, -1, PHONE)).toEqual(middle);
    expect(nextSize(small, -1, PHONE)).toBeNull();
  });

  it('continues from a size made with the mouse', () => {
    const wide = { width: 700, height: 210 };
    const screen = { width: 1440, height: 900 };
    expect(nextSize(wide, -1, screen)?.width).toBe(480);
    expect(nextSize(wide, 1, screen)).toBeNull();
    expect(nextSize({ width: 300, height: 500 }, 1, screen)?.width).toBe(360);
  });
});

describe('resizeBox', () => {
  const SCREEN = { width: 1000, height: 800 };
  // A video of 296 × 260, with a border of 2 around it and the bar of 36 above.
  const box = { left: 400, top: 300, right: 700, bottom: 600 };

  /** Where the box is on the screen, from its place and size. */
  function edges({ place, size }: ReturnType<typeof resizeBox>) {
    const width = size.width + 4;
    const height = size.height + 40;
    const left = 8 + place.x * (SCREEN.width - 16 - width);
    const top = 8 + place.y * (SCREEN.height - 64 - height);
    return [left, top, left + width, top + height].map(Math.round);
  }

  it('moves only the dragged edge', () => {
    expect(edges(resizeBox(box, { x: 1, y: 0 }, 50, 99, SCREEN))).toEqual([400, 300, 750, 600]);
    expect(edges(resizeBox(box, { x: 0, y: -1 }, 99, -50, SCREEN))).toEqual([400, 250, 700, 600]);
  });

  it('moves two edges from a corner', () => {
    expect(edges(resizeBox(box, { x: -1, y: 1 }, -100, 40, SCREEN))).toEqual([300, 300, 700, 640]);
  });

  it('keeps the video at least 200 × 200', () => {
    const { size } = resizeBox(box, { x: 1, y: 1 }, -900, -900, SCREEN);
    expect(size).toEqual({ width: 200, height: 200 });
    // Pushing the left edge too far to the right doesn't push the player away.
    expect(edges(resizeBox(box, { x: -1, y: 0 }, 900, 0, SCREEN))).toEqual([496, 300, 700, 600]);
  });

  it('stops at the edge of the screen and above the buttons', () => {
    const { place, size } = resizeBox(box, { x: 1, y: 1 }, 900, 900, SCREEN);
    expect(edges({ place, size })).toEqual([400, 300, 992, 744]);
    // As big as it gets, there's no free space left to divide by.
    const all = { left: 8, top: 8, right: 992, bottom: 700 };
    expect(resizeBox(all, { x: 0, y: 1 }, 0, 900, SCREEN).place).toEqual({ x: 0, y: 0 });
  });
});

describe('moveBy', () => {
  it('follows the finger', () => {
    // 400 - 2 × 8 - 204 = 180 free pixels sideways, 800 - 8 - 56 - 240 = 496 up and down.
    expect(moveBy({ x: 1, y: 1 }, -90, -248, BOX, PHONE)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('stops at the edges', () => {
    expect(moveBy({ x: 1, y: 1 }, 500, -5000, BOX, PHONE)).toEqual({ x: 1, y: 0 });
  });

  it('works when there is no free space', () => {
    expect(moveBy({ x: 1, y: 1 }, -20, 0, PHONE, PHONE)).toEqual({ x: 0, y: 1 });
  });
});

describe('letGo', () => {
  const middle = { x: 0.4, y: 0.6 };
  /** A movement in a straight line from 0, 0, seen every 10 ms. */
  const move = (dx: number, dy: number, time: number) =>
    Array.from({ length: time / 10 + 1 }, (_, i) => {
      const part = (i * 10) / time;
      return { x: dx * part, y: dy * part, time: i * 10 };
    });

  it('stays where it is after a slow drag', () => {
    expect(letGo(middle, move(100, -100, 1000))).toEqual(middle);
  });

  it('goes to the corner after a diagonal flick', () => {
    expect(letGo(middle, move(80, -80, 80))).toEqual({ x: 1, y: 0 });
    expect(letGo(middle, move(-80, 60, 80))).toEqual({ x: 0, y: 1 });
  });

  it('goes to the side after a straight flick, at the same height', () => {
    expect(letGo(middle, move(-100, 10, 80))).toEqual({ x: 0, y: 0.6 });
    expect(letGo(middle, move(5, -100, 80))).toEqual({ x: 0.4, y: 0 });
  });

  it('is not a flick when the finger stopped before letting go', () => {
    const stopped = [...move(200, 0, 100), { x: 200, y: 0, time: 400 }];
    expect(letGo(middle, stopped)).toEqual(middle);
  });

  it('stays without any movement', () => {
    expect(letGo(middle, [])).toEqual(middle);
    expect(letGo(middle, [{ x: 1, y: 1, time: 5 }])).toEqual(middle);
  });
});
