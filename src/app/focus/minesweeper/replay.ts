// Every move of a game is kept, so a finished game can be watched again: the
// rules are pure functions, so playing the same moves on the same mines always
// gives the same boards.
import { chord, Game, reveal, sameBoard, toggleFlag } from './minesweeper';

export interface Move {
  kind: 'open' | 'chord' | 'flag';
  index: number;
  /** Milliseconds since the first click. */
  at: number;
}

export function applyMove(game: Game, move: Move): Game {
  switch (move.kind) {
    case 'open':
      return reveal(game, move.index);
    case 'chord':
      return chord(game, move.index);
    case 'flag':
      return toggleFlag(game, move.index);
  }
}

/** The board after the first `count` moves. */
export function replayTo(game: Game, moves: readonly Move[], count: number): Game {
  return moves.slice(0, count).reduce(applyMove, sameBoard(game));
}

/** How long to wait before showing move `index`: as it was played, but never a long pause. */
export function replayDelay(moves: readonly Move[], index: number): number {
  const gap = moves[index].at - (index === 0 ? 0 : moves[index - 1].at);
  return Math.min(1000, Math.max(80, gap));
}
