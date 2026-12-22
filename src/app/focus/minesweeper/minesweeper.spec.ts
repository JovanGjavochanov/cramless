// The game rules, on small boards with the mines placed by hand.
import {
  boardValue,
  chord,
  Game,
  LEVELS,
  maxMines,
  minesLeft,
  neighbours,
  newGame,
  placeMines,
  reveal,
  sameBoard,
  toggleFlag,
  withMines,
} from './minesweeper';

function board(rows: number, cols: number, mines: number[]): Game {
  return withMines(newGame({ rows, cols, mines: mines.length }), new Set(mines));
}

/** A 3×3 board with one mine in the top-left corner:  * 1 .  /  1 1 .  /  . . . */
const cornerMine = () => board(3, 3, [0]);

function picture(game: Game): string {
  const marks = game.cells.map((cell) =>
    cell.flagged ? 'F' : !cell.open ? '#' : cell.mine ? '*' : String(cell.around),
  );
  return Array.from({ length: game.rows }, (_, row) =>
    marks.slice(row * game.cols, (row + 1) * game.cols).join(''),
  ).join('/');
}

describe('minesweeper rules', () => {
  it('finds the neighbours of corner, edge and middle cells', () => {
    const size = { rows: 3, cols: 3 };

    expect(neighbours(size, 0)).toEqual([1, 3, 4]);
    expect(neighbours(size, 1)).toEqual([0, 2, 3, 4, 5]);
    expect(neighbours(size, 4)).toHaveLength(8);
  });

  it('has the standard levels', () => {
    expect(newGame(LEVELS.beginner).cells).toHaveLength(81);
    expect(newGame(LEVELS.intermediate).cells).toHaveLength(256);
    expect(newGame(LEVELS.expert).cells).toHaveLength(480);
  });

  it('counts the mines around each cell', () => {
    expect(cornerMine().cells.map((c) => c.around)).toEqual([0, 1, 0, 1, 1, 0, 0, 0, 0]);
  });

  it('never puts a mine on the first cell opened or around it, even on the fullest board', () => {
    for (const first of [0, 12, 24]) {
      const game = placeMines(newGame({ rows: 5, cols: 5, mines: maxMines(5, 5) }), first, () => 0);

      expect([first, ...neighbours(game, first)].some((i) => game.cells[i].mine)).toBe(false);
      expect(game.cells.filter((c) => c.mine)).toHaveLength(16);
    }
  });

  it('opens everything around an empty cell, but not the flagged cells', () => {
    expect(picture(reveal(toggleFlag(cornerMine(), 2), 8))).toBe('#1F/110/000');
  });

  it('opens only the cell itself when a mine is next to it', () => {
    expect(picture(reveal(cornerMine(), 4))).toBe('###/#1#/###');
  });

  it('is won when every safe cell is open, and then flags the mines', () => {
    const won = reveal(cornerMine(), 8);

    expect(won.status).toBe('won');
    expect(picture(won)).toBe('F10/110/000');
    expect(minesLeft(won)).toBe(0);
  });

  it('is lost on a mine: shows the others, remembers the one hit, ignores moves', () => {
    const lost = reveal(board(2, 2, [0, 3]), 0);

    expect(lost.status).toBe('lost');
    expect(lost.hit).toEqual([0]);
    expect(picture(lost)).toBe('*#/#*');
    expect(reveal(lost, 1)).toBe(lost);
    expect(toggleFlag(lost, 1)).toBe(lost);
  });

  it('flags a closed cell, which then cannot be opened', () => {
    const flagged = toggleFlag(cornerMine(), 0);

    expect(minesLeft(flagged)).toBe(0);
    expect(reveal(flagged, 0)).toBe(flagged);
    expect(toggleFlag(flagged, 0).cells[0].flagged).toBe(false);
  });

  it('gives the same mines again with nothing opened or flagged', () => {
    const again = sameBoard(reveal(cornerMine(), 0));

    expect(picture(again)).toBe('###/###/###');
    expect(again.cells[0].mine).toBe(true);
    expect(again.status).toBe('playing');
    expect(again.hit).toEqual([]);
  });
});

describe('chording', () => {
  const middleOpen = () => reveal(cornerMine(), 4);

  it('opens the rest around a number that has all its flags', () => {
    expect(chord(toggleFlag(middleOpen(), 0), 4).status).toBe('won');
  });

  it('does nothing with too few or too many flags, or on a closed cell', () => {
    const none = middleOpen();
    const two = toggleFlag(toggleFlag(middleOpen(), 0), 1);

    expect(chord(none, 4)).toBe(none);
    expect(chord(two, 4)).toBe(two);
    expect(chord(none, 8)).toBe(none);
  });

  it('is lost when the flag is on the wrong cell', () => {
    const lost = chord(toggleFlag(middleOpen(), 1), 4);

    expect(lost.status).toBe('lost');
    expect(lost.hit).toEqual([0]);
    expect(lost.cells[1].flagged).toBe(true); // stays, so the board can mark it as wrong
  });
});

describe('boardValue (3BV)', () => {
  it('is 1 when one opening clears the board', () => {
    expect(boardValue(cornerMine())).toBe(1);
  });

  it('counts one click for each number no opening uncovers', () => {
    // A mine in the middle of 3×3: eight 1s and no empty cell.
    expect(boardValue(board(3, 3, [4]))).toBe(8);
  });

  it('counts separate openings, and the numbers between them once', () => {
    // . 1 * 1 .  in every row: an opening on each side of a column of mines.
    expect(boardValue(board(3, 5, [2, 7, 12]))).toBe(2);
  });
});
