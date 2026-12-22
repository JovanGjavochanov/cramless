// What Minesweeper keeps between visits, and the runtime checks for reading it
// back (types are erased, so saved JSON is `unknown` until it's checked).
import { ParseResult } from '../../core/parse-result';
import { isIsoDate } from '../../data/parse-preset';
import { BoardSize, CUSTOM_LIMITS, Level, LEVELS, maxMines, StandardLevel } from './minesweeper';
import { GameResult, LevelRecord, RecordKey, Records } from './results';

export const CELL_SIZES = [24, 28, 32, 36, 40, 48] as const;
export type CellSize = (typeof CELL_SIZES)[number];

export type Chording = 'click' | 'both-buttons' | 'off';
export type CellStyle = 'colours' | 'plain' | 'letters';

export interface GameSettings {
  level: Level;
  /** The last custom board. */
  custom: BoardSize;
  noGuessing: boolean;
  chording: Chording;
  cellSize: CellSize;
  cellStyle: CellStyle;
  showTimer: boolean;
  /** Single-letter shortcuts, only while the focus is in the game. */
  hotkeys: boolean;
  /** Shows which cells a press would open. */
  highlight: boolean;
  middleClickNewGame: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  level: 'beginner',
  custom: { rows: 20, cols: 20, mines: 60 },
  noGuessing: false,
  chording: 'click',
  cellSize: 28, // 9 columns of it fit a 320px phone
  cellStyle: 'colours',
  showTimer: true,
  hotkeys: true,
  highlight: true,
  middleClickNewGame: false,
};

export interface SavedRecords {
  records: Records;
  /** The last games, newest first. */
  recent: GameResult[];
}

const STANDARD_LEVELS = Object.keys(LEVELS) as StandardLevel[];
const ALL_LEVELS: readonly Level[] = [...STANDARD_LEVELS, 'custom'];
export const RECORD_KEYS: readonly RecordKey[] = STANDARD_LEVELS.flatMap((level): RecordKey[] => [
  level,
  `${level}-no-guessing`,
]);

export function parseSettings(data: unknown): ParseResult<GameSettings> {
  const ok =
    isObject(data) &&
    isOneOf(data['level'], ALL_LEVELS) &&
    isCustomBoard(data['custom']) &&
    isOneOf<Chording>(data['chording'], ['click', 'both-buttons', 'off']) &&
    isOneOf(data['cellSize'], CELL_SIZES) &&
    isOneOf<CellStyle>(data['cellStyle'], ['colours', 'plain', 'letters']) &&
    ['noGuessing', 'showTimer', 'hotkeys', 'highlight', 'middleClickNewGame'].every(
      (key) => typeof data[key] === 'boolean',
    );
  // Safe: every field was just checked.
  return ok
    ? { ok: true, value: data as unknown as GameSettings }
    : { ok: false, errors: ['the saved Minesweeper options are not valid'] };
}

export function parseRecords(data: unknown): ParseResult<SavedRecords> {
  const ok =
    isObject(data) &&
    isObject(data['records']) &&
    Object.entries(data['records']).every(
      ([key, value]) => isOneOf(key, RECORD_KEYS) && isLevelRecord(value),
    ) &&
    Array.isArray(data['recent']) &&
    data['recent'].every(isGameResult);
  return ok
    ? { ok: true, value: data as unknown as SavedRecords }
    : { ok: false, errors: ['the saved Minesweeper records are not valid'] };
}

function isLevelRecord(value: unknown): value is LevelRecord {
  return (
    isObject(value) &&
    ['played', 'won', 'streak', 'bestStreak'].every((key) => isAmount(value[key])) &&
    ['bestTimeMs', 'bestSpeed', 'bestEfficiency'].every(
      (key) => value[key] === null || isAmount(value[key]),
    )
  );
}

function isGameResult(value: unknown): value is GameResult {
  return (
    isObject(value) &&
    isIsoDate(value['date']) &&
    isOneOf(value['level'], ALL_LEVELS) &&
    typeof value['noGuessing'] === 'boolean' &&
    typeof value['won'] === 'boolean' &&
    ['timeMs', 'boardValue', 'clicks'].every((key) => isAmount(value[key]))
  );
}

function isCustomBoard(value: unknown): value is BoardSize {
  if (!isObject(value)) {
    return false;
  }
  const { rows, cols, mines } = value;
  return (
    isWholeBetween(rows, CUSTOM_LIMITS.rows.min, CUSTOM_LIMITS.rows.max) &&
    isWholeBetween(cols, CUSTOM_LIMITS.cols.min, CUSTOM_LIMITS.cols.max) &&
    isWholeBetween(mines, 1, maxMines(rows, cols))
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isWholeBetween(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function isOneOf<T>(value: unknown, allowed: readonly T[]): value is T {
  return (allowed as readonly unknown[]).includes(value);
}
