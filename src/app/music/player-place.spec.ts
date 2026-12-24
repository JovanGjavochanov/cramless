import { letGo, moveBy, nextCorner, widthsFor } from './player-place';

const PHONE = { width: 400, height: 800 };
const BOX = { width: 204, height: 240 };

describe('widthsFor', () => {
  it('offers bigger players on bigger screens', () => {
    expect(widthsFor({ width: 320, height: 640 })).toEqual([200, 280]);
    expect(widthsFor(PHONE)).toEqual([200, 280, 360]);
    expect(widthsFor({ width: 1440, height: 900 })).toEqual([200, 280, 360, 480]);
  });

  it('looks at the height too, and always keeps the smallest', () => {
    expect(widthsFor({ width: 800, height: 340 })).toEqual([200, 280, 360]);
    expect(widthsFor({ width: 150, height: 150 })).toEqual([200]);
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

describe('nextCorner', () => {
  it('goes around all four and back', () => {
    const start = { x: 1, y: 1 };
    const first = nextCorner(start);
    const second = nextCorner(first);
    const third = nextCorner(second);
    expect([first, second, third]).toEqual([
      { x: 0, y: 1 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(nextCorner(third)).toEqual(start);
  });

  it('counts from the nearest corner', () => {
    expect(nextCorner({ x: 0.2, y: 0.1 })).toEqual({ x: 1, y: 0 });
  });
});
