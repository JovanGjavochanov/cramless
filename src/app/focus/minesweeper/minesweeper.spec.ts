// The game rules, on small boards with the mines placed by hand.
import {
  Game,
  minesLeft,
  neighbours,
  newGame,
  placeMines,
  reveal,
  toggleFlag,
  withMines,
} from './minesweeper';

const never = (): number => {
  throw new Error('random should not be needed once the mines are placed');
};

/** A 3×3 board with one mine in the top-left corner:  * 1 .  /  1 1 .  /  . . . */
function cornerMine(): Game {
  return withMines(newGame(3, 3, 1), new Set([0]));
}

function picture(game: Game): string {
  return game.cells
    .map((cell, i) => {
      const mark = cell.flagged ? 'F' : !cell.open ? '#' : cell.mine ? '*' : String(cell.around);
      return i % game.cols === game.cols - 1 ? mark + '\n' : mark;
    })
    .join('');
}

describe('minesweeper', () => {
  it('finds the neighbours of corner, edge and middle cells', () => {
    const board = { rows: 3, cols: 3 };

    expect(neighbours(board, 0)).toEqual([1, 3, 4]);
    expect(neighbours(board, 1)).toEqual([0, 2, 3, 4, 5]);
    expect(neighbours(board, 4)).toHaveLength(8);
  });

  it('counts the mines around each cell', () => {
    expect(cornerMine().cells.map((c) => c.around)).toEqual([0, 1, 0, 1, 1, 0, 0, 0, 0]);
  });

  it('never puts a mine on the first cell opened or around it', () => {
    // A random that always picks the first candidate, so the mines go as close as allowed.
    for (const first of [0, 12, 24]) {
      const game = placeMines(newGame(5, 5, 10), first, () => 0);
      const clear = [first, ...neighbours(game, first)];

      expect(clear.some((i) => game.cells[i].mine)).toBe(false);
      expect(game.cells.filter((c) => c.mine)).toHaveLength(10);
    }
  });

  it('places the mines on the first move, then opens the cell', () => {
    const game = reveal(newGame(5, 5, 3), 12, Math.random);

    expect(game.status).not.toBe('ready');
    expect(game.cells[12].open).toBe(true);
    expect(game.cells.filter((c) => c.mine)).toHaveLength(3);
  });

  it('opens everything around a cell with no mines around it (flood fill)', () => {
    const game = reveal(cornerMine(), 8, never);

    expect(picture(game)).toBe('#1' + '0\n' + '110\n' + '000\n');
  });

  it('opens only the cell itself when a mine is next to it', () => {
    const game = reveal(cornerMine(), 4, never);

    expect(picture(game)).toBe('###\n#1#\n###\n');
    expect(game.status).toBe('playing');
  });

  it('is won when every safe cell is open', () => {
    expect(reveal(cornerMine(), 8, never).status).toBe('won');
  });

  it('is lost on a mine, and then shows every mine and ignores moves', () => {
    const lost = reveal(withMines(newGame(2, 2, 2), new Set([0, 3])), 0, never);

    expect(lost.status).toBe('lost');
    expect(picture(lost)).toBe('*#\n#*\n');
    expect(reveal(lost, 1, never)).toBe(lost);
    expect(toggleFlag(lost, 1)).toBe(lost);
  });

  it('flags and unflags a closed cell, which then cannot be opened', () => {
    const flagged = toggleFlag(cornerMine(), 0);

    expect(minesLeft(flagged)).toBe(0);
    expect(reveal(flagged, 0, never).status).toBe('playing');
    expect(toggleFlag(flagged, 0).cells[0].flagged).toBe(false);
  });

  it("doesn't open flagged cells during a flood fill", () => {
    const flagged = toggleFlag(cornerMine(), 2);

    expect(picture(reveal(flagged, 8, never))).toBe('#1F\n110\n000\n');
  });
});
