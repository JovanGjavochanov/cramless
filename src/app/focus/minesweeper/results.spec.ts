// Records after finished games, and the runtime check of what's saved.
import { addResult, efficiency, GameResult, Records, speed } from './results';
import { DEFAULT_SETTINGS, parseRecords, parseSettings } from './saved-game-data';

function result(changes: Partial<GameResult> = {}): GameResult {
  return {
    date: '2026-12-22',
    level: 'beginner',
    noGuessing: false,
    won: true,
    timeMs: 20_000,
    boardValue: 20,
    clicks: 25,
    ...changes,
  };
}

/** The records after these games, in order. */
function after(...games: GameResult[]): Records {
  return games.reduce((records, game) => addResult(records, game).records, {} as Records);
}

describe('results', () => {
  it('works out speed and efficiency', () => {
    expect(speed(result())).toBe(1);
    expect(efficiency(result())).toBe(0.8);
    expect(efficiency(result({ clicks: 16 }))).toBe(1.25);
  });

  it('sets every best on the first win, and only the beaten ones later', () => {
    const first = addResult({}, result());
    expect(first.bests).toEqual(['time', 'speed', 'efficiency']);

    // Faster, but with more clicks.
    const second = addResult(first.records, result({ timeMs: 10_000, clicks: 40 }));
    expect(second.bests).toEqual(['streak', 'time', 'speed']);
    expect(second.records.beginner).toMatchObject({ bestTimeMs: 10_000, bestEfficiency: 0.8 });
  });

  it('counts wins, losses and the streak', () => {
    const lost = result({ won: false, timeMs: 1 });

    expect(after(result(), result(), lost, result()).beginner).toMatchObject({
      played: 4,
      won: 3,
      streak: 1,
      bestStreak: 2,
      bestTimeMs: 20_000, // the loss was faster, but isn't a time
    });
  });

  it('counts a very easy board as a win, but not for time or speed', () => {
    const { records, bests } = addResult({}, result({ boardValue: 4, timeMs: 500 }));

    expect(bests).toEqual(['efficiency']);
    expect(records.beginner).toMatchObject({ won: 1, bestTimeMs: null, bestSpeed: null });
  });

  it('keeps no-guessing apart, and custom boards out', () => {
    const records = after(result({ noGuessing: true }), result({ level: 'custom' }));

    expect(Object.keys(records)).toEqual(['beginner-no-guessing']);
  });
});

describe('saved game data', () => {
  it('accepts what the app saves', () => {
    const saved = { records: after(result(), result({ won: false })), recent: [result()] };

    expect(parseRecords(JSON.parse(JSON.stringify(saved)))).toEqual({ ok: true, value: saved });
    expect(parseSettings(DEFAULT_SETTINGS).ok).toBe(true);
  });

  it('refuses broken records', () => {
    for (const broken of [
      null,
      { records: {} },
      { records: { master: {} }, recent: [] },
      { records: { beginner: { played: 'many' } }, recent: [] },
      { records: {}, recent: [{ ...result(), timeMs: -1 }] },
      { records: {}, recent: [{ ...result(), date: 'yesterday' }] },
    ]) {
      expect(parseRecords(broken).ok).toBe(false);
    }
  });

  it('refuses broken options, such as a custom board with too many mines', () => {
    for (const change of [
      { level: 'evil' },
      { cellSize: 5 },
      { hotkeys: 'yes' },
      { custom: { rows: 5, cols: 5, mines: 17 } },
      { custom: { rows: 500, cols: 500, mines: 1 } },
    ]) {
      expect(parseSettings({ ...DEFAULT_SETTINGS, ...change }).ok).toBe(false);
    }
  });
});
