// Works out what is certain on a board from what the player can see: the open
// numbers and the number of mines. It never looks at where the mines are.
// Two things use it: "no guessing" boards (keep only boards it can finish) and
// the hint button (point at something it's certain about).
//
// The rules, applied again and again until nothing new comes out:
// 1. A number's unknown cells hold (number − known mines around it) mines.
// 2. Compare two numbers A and B that share cells. If B needs so many more
//    mines than A that all cells only B touches must be mines, then they are,
//    and the cells only A touches are safe. This covers the well-known 1–1 and
//    1–2 patterns, and with A = nothing, "all of these are mines".
// 3. When all mines are known the rest is safe, and when as many cells as
//    mines are left they are all mines.
import { Game, neighbours, placeMines, reveal } from './minesweeper';

export interface Certain {
  safe: ReadonlySet<number>;
  mines: ReadonlySet<number>;
}

interface Constraint {
  cells: number[];
  mines: number;
}

/** What is certain now. `known` are mines found earlier, to not work them out again. */
export function deduce(game: Game, known: ReadonlySet<number> = new Set()): Certain {
  const safe = new Set<number>();
  const mines = new Set(known);
  let before: number;
  do {
    before = safe.size + mines.size;
    const constraints = readNumbers(game, safe, mines);
    for (const c of constraints.values()) {
      if (c.mines === 0) {
        c.cells.forEach((i) => safe.add(i));
      } else if (c.mines === c.cells.length) {
        c.cells.forEach((i) => mines.add(i));
      }
    }
    // The slower comparison only when the simple rule found nothing new.
    if (safe.size + mines.size === before) {
      comparePairs(game, constraints, safe, mines);
    }
    if (safe.size + mines.size === before) {
      countMines(game, safe, mines);
    }
  } while (safe.size + mines.size > before);
  return { safe, mines };
}

/** Rule 1: what each open number still says about the cells nobody knows yet. */
function readNumbers(
  game: Game,
  safe: ReadonlySet<number>,
  mines: ReadonlySet<number>,
): Map<number, Constraint> {
  const result = new Map<number, Constraint>();
  game.cells.forEach((cell, i) => {
    if (!cell.open || cell.around === 0) {
      return;
    }
    const closed = neighbours(game, i).filter((n) => !game.cells[n].open);
    const cells = closed.filter((n) => !safe.has(n) && !mines.has(n));
    if (cells.length > 0) {
      result.set(i, { cells, mines: cell.around - closed.filter((n) => mines.has(n)).length });
    }
  });
  return result;
}

/** Rule 2, for every two numbers close enough to share cells (at most 2 apart). */
function comparePairs(
  game: Game,
  constraints: ReadonlyMap<number, Constraint>,
  safe: Set<number>,
  mines: Set<number>,
): void {
  for (const [i, a] of constraints) {
    const row = Math.floor(i / game.cols);
    const col = i % game.cols;
    for (let r = Math.max(0, row - 2); r <= Math.min(game.rows - 1, row + 2); r++) {
      for (let c = Math.max(0, col - 2); c <= Math.min(game.cols - 1, col + 2); c++) {
        const b = constraints.get(r * game.cols + c);
        if (b === undefined || b === a) {
          continue;
        }
        const onlyB = b.cells.filter((n) => !a.cells.includes(n));
        if (onlyB.length < b.cells.length && b.mines - a.mines === onlyB.length) {
          onlyB.forEach((n) => mines.add(n));
          a.cells.filter((n) => !b.cells.includes(n)).forEach((n) => safe.add(n));
        }
      }
    }
  }
}

/** Rule 3. */
function countMines(game: Game, safe: Set<number>, mines: Set<number>): void {
  const unknown = game.cells
    .map((_, i) => i)
    .filter((i) => !game.cells[i].open && !safe.has(i) && !mines.has(i));
  const left = game.mines - mines.size;
  if (left === 0) {
    unknown.forEach((i) => safe.add(i));
  } else if (left === unknown.length) {
    unknown.forEach((i) => mines.add(i));
  }
}

/** Whether the board can be finished from `start` without ever guessing. */
export function solvable(game: Game, start: number): boolean {
  let current = reveal(game, start);
  let known: ReadonlySet<number> = new Set();
  while (current.status === 'playing') {
    const certain = deduce(current, known);
    if (certain.safe.size === 0) {
      return false;
    }
    for (const i of certain.safe) {
      current = reveal(current, i);
    }
    known = certain.mines;
  }
  return current.status === 'won';
}

/**
 * Places the mines so the board can be finished without guessing, by trying
 * random boards until the solver finishes one. Null when `outOfTime` says stop
 * first: crowded custom boards may have no such layout.
 */
export function placeWithoutGuessing(
  game: Game,
  start: number,
  random: () => number,
  outOfTime: () => boolean,
): Game | null {
  const unflagged: Game = { ...game, cells: game.cells.map((c) => ({ ...c, flagged: false })) };
  do {
    const board = placeMines(unflagged, start, random);
    if (solvable(board, start)) {
      // Put back any flags the player set before the first click.
      return {
        ...board,
        cells: board.cells.map((c, i) => ({ ...c, flagged: game.cells[i].flagged })),
      };
    }
  } while (!outOfTime());
  return null;
}

export type Hint =
  | { kind: 'safe'; index: number }
  | { kind: 'mine'; index: number }
  | { kind: 'wrong-flag'; index: number }
  | { kind: 'unknown' };

/** One thing the player can be sure of, checking their flags first. */
export function findHint(game: Game): Hint {
  const { safe, mines } = deduce(game);
  for (const index of safe) {
    if (game.cells[index].flagged) {
      return { kind: 'wrong-flag', index };
    }
  }
  const [safeCell] = safe;
  if (safeCell !== undefined) {
    return { kind: 'safe', index: safeCell };
  }
  const unflagged = [...mines].find((i) => !game.cells[i].flagged);
  return unflagged === undefined ? { kind: 'unknown' } : { kind: 'mine', index: unflagged };
}
