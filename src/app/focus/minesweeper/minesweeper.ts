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
// 4. Chording: on an open number with exactly that many flags around it, all
//    the other cells around it open at once. A wrong flag makes that a loss.

export interface Cell {
  mine: boolean;
  open: boolean;
  flagged: boolean;
  /** Mines in the up to 8 cells around this one. */
  around: number;
}

export type GameStatus = 'ready' | 'playing' | 'won' | 'lost';

export interface BoardSize {
  rows: number;
  cols: number;
  mines: number;
}

export interface Game extends BoardSize {
  /** Row by row: the cell at (row, col) is cells[row * cols + col]. */
  cells: readonly Cell[];
  status: GameStatus;
  /** The mines the losing move opened (a chord can hit more than one). Empty until then. */
  hit: readonly number[];
}

/** The three standard sizes, the same everywhere Minesweeper is played. */
export const LEVELS = {
  beginner: { rows: 9, cols: 9, mines: 10 },
  intermediate: { rows: 16, cols: 16, mines: 40 },
  expert: { rows: 16, cols: 30, mines: 99 },
} as const satisfies Record<string, BoardSize>;

export type StandardLevel = keyof typeof LEVELS;
export type Level = StandardLevel | 'custom';

/** The name of a level, for buttons and tables. */
export const LEVEL_NAMES: Record<Level, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  expert: 'Expert',
  custom: 'Custom',
};

/** What a custom board may be. */
export const CUSTOM_LIMITS = {
  cols: { min: 5, max: 40 },
  rows: { min: 5, max: 30 },
} as const;

/** The most mines that still leave the first cell and its 8 neighbours clear (rule 1). */
export function maxMines(rows: number, cols: number): number {
  return rows * cols - 9;
}

export function newGame({ rows, cols, mines }: BoardSize): Game {
  const empty: Cell = { mine: false, open: false, flagged: false, around: 0 };
  const cells = Array.from({ length: rows * cols }, () => empty);
  return { rows, cols, mines, cells, status: 'ready', hit: [] };
}

/** The indices of the cells around `index`, without going off the board. */
export function neighbours(board: Pick<Game, 'rows' | 'cols'>, index: number): number[] {
  const row = Math.floor(index / board.cols);
  const col = index % board.cols;
  const result: number[] = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(board.rows - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(board.cols - 1, col + 1); c++) {
      if (r !== row || c !== col) {
        result.push(r * board.cols + c);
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

/** The same mines with nothing opened or flagged: for playing a board again, and for replays. */
export function sameBoard(game: Game): Game {
  const cells = game.cells.map((cell) => ({ ...cell, open: false, flagged: false }));
  return { ...game, cells, status: 'playing', hit: [] };
}

/** Opens one cell (rules 2 and 3). The mines must have been placed. */
export function reveal(game: Game, index: number): Game {
  return openAll(game, [index]);
}

/** The cells a click on `index` would chord open, or none when rule 4 doesn't apply. */
export function chordTargets(game: Game, index: number): number[] {
  const cell = game.cells[index];
  if (!cell.open || cell.around === 0) {
    return [];
  }
  const around = neighbours(game, index);
  const flags = around.filter((i) => game.cells[i].flagged).length;
  return flags === cell.around
    ? around.filter((i) => !game.cells[i].open && !game.cells[i].flagged)
    : [];
}

/** Rule 4. */
export function chord(game: Game, index: number): Game {
  return openAll(game, chordTargets(game, index));
}

function openAll(game: Game, targets: readonly number[]): Game {
  const toOpen = targets.filter((i) => !game.cells[i].open && !game.cells[i].flagged);
  if (game.status !== 'playing' || toOpen.length === 0) {
    return game;
  }
  const hit = toOpen.filter((i) => game.cells[i].mine);
  if (hit.length > 0) {
    // Lost: show every mine that wasn't flagged. The flags stay, so wrong ones can be marked.
    const cells = game.cells.map((c) => (c.mine && !c.flagged ? { ...c, open: true } : c));
    return { ...game, cells, status: 'lost', hit };
  }

  // Rule 2: keep opening around every cell that has no mines around it.
  const cells = [...game.cells];
  const queue = [...toOpen];
  for (let next = 0; next < queue.length; next++) {
    const i = queue[next];
    if (cells[i].open || cells[i].flagged) {
      continue;
    }
    cells[i] = { ...cells[i], open: true };
    if (cells[i].around === 0) {
      queue.push(...neighbours(game, i));
    }
  }

  const won = cells.every((cell) => cell.mine || cell.open);
  return won
    ? { ...game, cells: cells.map((c) => (c.mine ? { ...c, flagged: true } : c)), status: 'won' }
    : { ...game, cells };
}

/** Puts a flag on a closed cell, or takes it off. Allowed before the first click too. */
export function toggleFlag(game: Game, index: number): Game {
  if (game.status === 'won' || game.status === 'lost' || game.cells[index].open) {
    return game;
  }
  const cells = game.cells.map((c, i) => (i === index ? { ...c, flagged: !c.flagged } : c));
  return { ...game, cells };
}

/** Mines minus flags: what the counter shows. Can go below 0 with too many flags. */
export function minesLeft(game: Game): number {
  return game.mines - game.cells.filter((cell) => cell.flagged).length;
}

/**
 * The board's 3BV: the fewest clicks that clear it without chording. One click
 * for each opening (a connected area of empty cells, with the numbers around
 * it), and one for each number that no opening uncovers.
 */
export function boardValue(game: Game): number {
  const covered = new Set<number>();
  let clicks = 0;
  game.cells.forEach((cell, start) => {
    if (cell.mine || cell.around > 0 || covered.has(start)) {
      return;
    }
    clicks++;
    const queue = [start];
    covered.add(start);
    for (let next = 0; next < queue.length; next++) {
      if (game.cells[queue[next]].around > 0) {
        continue; // a number: the opening stops here
      }
      for (const i of neighbours(game, queue[next])) {
        if (!covered.has(i)) {
          covered.add(i);
          queue.push(i);
        }
      }
    }
  });
  const alone = game.cells.filter((cell, i) => !cell.mine && !covered.has(i)).length;
  return clicks + alone;
}
