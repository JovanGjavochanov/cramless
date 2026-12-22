// The solver behind no-guessing boards and hints. Rows are drawn as text:
// * is a mine, . is not, and `open` lists the cells the player opened.
import { Game, LEVELS, newGame, reveal, toggleFlag, withMines } from './minesweeper';
import { deduce, findHint, placeWithoutGuessing, solvable } from './solver';

function draw(rows: string[], open: number[] = []): Game {
  const text = rows.join('');
  const mines = new Set([...text].flatMap((c, i) => (c === '*' ? [i] : [])));
  const game = withMines(
    newGame({ rows: rows.length, cols: rows[0].length, mines: mines.size }),
    mines,
  );
  return open.reduce(reveal, game);
}

/** The same numbers every run: a small well-known generator (mulberry32). */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('deduce', () => {
  it('knows a number with as many closed cells as mines left', () => {
    // Opening the right side leaves the corner as the only closed cell next to a 1.
    const { mines } = deduce(draw(['*...', '....', '*...'], [3]));

    expect([...mines].sort()).toEqual([0, 8]);
  });

  it('solves the 1–2 pattern along a wall', () => {
    // Top row closed, bottom row opened: 1 2 2 1 says the two middle cells are the mines.
    const { safe, mines } = deduce(draw(['.**.', '....'], [4, 5, 6, 7]));

    expect([...mines].sort()).toEqual([1, 2]);
    expect([...safe].sort()).toEqual([0, 3]);
  });

  it('uses the number of mines left', () => {
    // The 2 has a mine on each side. Those are both mines there are, so the rest is safe.
    const { safe, mines } = deduce(draw(['*.*...'], [1]));

    expect([...mines]).toEqual([0, 2]);
    expect([...safe]).toEqual([3, 4, 5]);
  });

  it('is certain of nothing on a true guess', () => {
    const { safe, mines } = deduce(draw(['*.', '..'], [3]));

    expect(safe.size + mines.size).toBe(0);
  });

  it('is never wrong, on many random boards', () => {
    const random = seeded(7);
    for (let n = 0; n < 60; n++) {
      const mines = new Set<number>();
      while (mines.size < 40) {
        mines.add(Math.floor(random() * 256));
      }
      let game = withMines(newGame(LEVELS.intermediate), mines);
      for (const i of [0, 100, 200, 255]) {
        game = game.cells[i].mine ? game : reveal(game, i);
      }
      const certain = deduce(game);

      expect([...certain.safe].every((i) => !game.cells[i].mine)).toBe(true);
      expect([...certain.mines].every((i) => game.cells[i].mine)).toBe(true);
    }
  });
});

describe('no-guessing boards', () => {
  it('tells a board that needs a guess from one that does not', () => {
    expect(solvable(draw(['*..', '...', '...']), 8)).toBe(true);
    // The 1 in the corner has three closed cells and nothing to compare it with.
    expect(solvable(draw(['*.', '..']), 3)).toBe(false);
  });

  it('makes solvable boards of every level, with the right number of mines', () => {
    for (const size of Object.values(LEVELS)) {
      const board = placeWithoutGuessing(newGame(size), 0, seeded(3), () => false);

      expect(board).not.toBeNull();
      expect(board?.cells.filter((c) => c.mine)).toHaveLength(size.mines);
      expect(board !== null && solvable(board, 0)).toBe(true);
    }
  });

  it('gives up when out of time, and keeps flags set before the first click', () => {
    const crowded = newGame({ rows: 9, cols: 9, mines: 60 });
    expect(placeWithoutGuessing(crowded, 0, seeded(1), () => true)).toBeNull();

    const flagged = toggleFlag(newGame(LEVELS.beginner), 80);
    expect(placeWithoutGuessing(flagged, 0, seeded(1), () => false)?.cells[80].flagged).toBe(true);
  });
});

describe('findHint', () => {
  const pattern = () => draw(['.**.', '....'], [4, 5, 6, 7]);

  it('points out a wrong flag first, then a safe cell, then a mine', () => {
    expect(findHint(toggleFlag(pattern(), 0))).toEqual({ kind: 'wrong-flag', index: 0 });
    expect(findHint(pattern()).kind).toBe('safe');
    // Mines on both sides of the 2, and a third somewhere in the last two cells.
    expect(findHint(draw(['*.**.'], [1]))).toEqual({ kind: 'mine', index: 0 });
  });

  it('says when nothing is certain', () => {
    expect(findHint(draw(['*.', '..'], [3]))).toEqual({ kind: 'unknown' });
  });
});
