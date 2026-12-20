// Minesweeper's rules as pure functions: no Angular, no randomness inside.
// The mines are placed by a `random` function passed in, so tests can place
// them exactly where they want.
//
// 1. The first opened cell and its neighbours never hold a mine: mines are
//    placed only after the first click, so the game never starts with a loss.
// 2. Opening a cell with no mines around it opens its neighbours too
//    (flood fill), with a queue rather than recursion.
// 3. Flagged cells can't be opened. Opening a mine loses; opening every safe
//    cell wins. A finished game ignores every move.

export interface Cell {
  mine: boolean;
  open: boolean;
  flagged: boolean;
  /** Mines in the up to 8 cells around this one. */
  around: number;
}

export type GameStatus = 'ready' | 'playing' | 'won' | 'lost';

export interface Game {
  rows: number;
  cols: number;
  mines: number;
  /** Row by row: the cell at (row, col) is cells[row * cols + col]. */
  cells: readonly Cell[];
  status: GameStatus;
}

/** Small enough for a 5-minute break, and to fit a phone screen. */
export const BEGINNER = { rows: 8, cols: 8, mines: 10 } as const;

export function newGame(rows: number, cols: number, mines: number): Game {
  const empty: Cell = { mine: false, open: false, flagged: false, around: 0 };
  return {
    rows,
    cols,
    mines,
    cells: Array.from({ length: rows * cols }, () => empty),
    status: 'ready',
  };
}

/** The indices of the cells around `index`, without going off the board. */
export function neighbours(game: Pick<Game, 'rows' | 'cols'>, index: number): number[] {
  const row = Math.floor(index / game.cols);
  const col = index % game.cols;
  const result: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = row + dr;
      const c = col + dc;
      if ((dr !== 0 || dc !== 0) && r >= 0 && r < game.rows && c >= 0 && c < game.cols) {
        result.push(r * game.cols + c);
      }
    }
  }
  return result;
}

/**
 * Places the mines anywhere except `safe` and its neighbours (rule 1).
 * `random` returns a number in [0, 1), like Math.random.
 */
export function placeMines(game: Game, safe: number, random: () => number): Game {
  const keepClear = new Set([safe, ...neighbours(game, safe)]);
  const candidates = game.cells.map((_, i) => i).filter((i) => !keepClear.has(i));
  // A partial Fisher–Yates shuffle: each pick is uniform among the cells left.
  const mines = new Set<number>();
  for (let n = 0; n < Math.min(game.mines, candidates.length); n++) {
    const pick = n + Math.floor(random() * (candidates.length - n));
    [candidates[n], candidates[pick]] = [candidates[pick], candidates[n]];
    mines.add(candidates[n]);
  }
  return withMines(game, mines);
}

/** The board with mines exactly at these indices, and the counts around each cell. */
export function withMines(game: Game, mines: ReadonlySet<number>): Game {
  const cells = game.cells.map((cell, i) => ({
    ...cell,
    mine: mines.has(i),
    around: neighbours(game, i).filter((n) => mines.has(n)).length,
  }));
  return { ...game, cells, mines: mines.size, status: 'playing' };
}

/** Opens a cell (rules 1–3). `random` is only used on the first move. */
export function reveal(game: Game, index: number, random: () => number): Game {
  let current = game.status === 'ready' ? placeMines(game, index, random) : game;
  if (current.status !== 'playing' || current.cells[index].open || current.cells[index].flagged) {
    return current;
  }
  if (current.cells[index].mine) {
    // Lost: show every mine.
    const cells = current.cells.map((cell) => (cell.mine ? { ...cell, open: true } : cell));
    return { ...current, cells, status: 'lost' };
  }

  // Rule 2: open the cell, and keep opening around every cell that has no mines around it.
  const cells = [...current.cells];
  const queue = [index];
  while (queue.length > 0) {
    const i = queue.shift() as number;
    if (cells[i].open || cells[i].flagged) {
      continue;
    }
    cells[i] = { ...cells[i], open: true };
    if (cells[i].around === 0) {
      queue.push(...neighbours(current, i));
    }
  }
  current = { ...current, cells };
  return isWon(current) ? { ...current, status: 'won' } : current;
}

/** Puts a flag on a closed cell, or takes it off. */
export function toggleFlag(game: Game, index: number): Game {
  const cell = game.cells[index];
  if (game.status !== 'playing' || cell.open) {
    return game;
  }
  const cells = game.cells.map((c, i) => (i === index ? { ...c, flagged: !c.flagged } : c));
  return { ...game, cells };
}

function isWon(game: Game): boolean {
  return game.cells.every((cell) => cell.mine || cell.open);
}

/** Mines minus flags: what the counter shows. Can go below 0 with too many flags. */
export function minesLeft(game: Game): number {
  return game.mines - game.cells.filter((cell) => cell.flagged).length;
}
