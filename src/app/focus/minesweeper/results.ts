// What a finished game was worth, and the records for each level. Pure
// functions; MinesweeperRecords saves what they return.
import { IsoDate } from '../../core/models';
import { Level, StandardLevel } from './minesweeper';

export interface GameResult {
  date: IsoDate;
  level: Level;
  noGuessing: boolean;
  won: boolean;
  timeMs: number;
  /** The board's 3BV: the fewest clicks that clear it without chording. */
  boardValue: number;
  /** Every click on the board, the wasted ones too. */
  clicks: number;
}

/** 3BV per second: how fast, whatever the board's difficulty. */
export function speed(result: Pick<GameResult, 'boardValue' | 'timeMs'>): number {
  return result.boardValue / (Math.max(1, result.timeMs) / 1000);
}

/** 3BV over clicks: 1 is one click per 3BV, and good chording gets above it. */
export function efficiency(result: Pick<GameResult, 'boardValue' | 'clicks'>): number {
  return result.boardValue / Math.max(1, result.clicks);
}

export interface LevelRecord {
  played: number;
  won: number;
  /** Wins in a row now, and the most there have been. */
  streak: number;
  bestStreak: number;
  bestTimeMs: number | null;
  bestSpeed: number | null;
  bestEfficiency: number | null;
}

/** No-guessing boards are easier to win, so they have records of their own. */
export type RecordKey = StandardLevel | `${StandardLevel}-no-guessing`;
export type Records = Partial<Record<RecordKey, LevelRecord>>;

/** Boards easier than this don't count for the best time: that would only be luck. */
export const MIN_BOARD_VALUE: Record<StandardLevel, number> = {
  beginner: 5,
  intermediate: 30,
  expert: 100,
};

export type Best = 'time' | 'speed' | 'efficiency' | 'streak';

/** Null for a custom board: those differ too much to compare. */
export function recordKey(result: Pick<GameResult, 'level' | 'noGuessing'>): RecordKey | null {
  if (result.level === 'custom') {
    return null;
  }
  return result.noGuessing ? `${result.level}-no-guessing` : result.level;
}

/** The records after this game, and which bests it beat. */
export function addResult(
  records: Records,
  result: GameResult,
): { records: Records; bests: Best[] } {
  const key = recordKey(result);
  if (key === null || result.level === 'custom') {
    return { records, bests: [] };
  }
  const old: LevelRecord = records[key] ?? {
    played: 0,
    won: 0,
    streak: 0,
    bestStreak: 0,
    bestTimeMs: null,
    bestSpeed: null,
    bestEfficiency: null,
  };
  const next: LevelRecord = { ...old, played: old.played + 1, streak: 0 };
  const bests: Best[] = [];

  if (result.won) {
    next.won++;
    next.streak = old.streak + 1;
    if (next.streak > old.bestStreak) {
      next.bestStreak = next.streak;
      // A "best streak" of 1 is just the first win.
      if (next.streak > 1) {
        bests.push('streak');
      }
    }
    const tooEasy = result.boardValue < MIN_BOARD_VALUE[result.level];
    if (!tooEasy && (old.bestTimeMs === null || result.timeMs < old.bestTimeMs)) {
      next.bestTimeMs = result.timeMs;
      bests.push('time');
    }
    if (!tooEasy && (old.bestSpeed === null || speed(result) > old.bestSpeed)) {
      next.bestSpeed = speed(result);
      bests.push('speed');
    }
    if (old.bestEfficiency === null || efficiency(result) > old.bestEfficiency) {
      next.bestEfficiency = efficiency(result);
      bests.push('efficiency');
    }
  }
  return { records: { ...records, [key]: next }, bests };
}
