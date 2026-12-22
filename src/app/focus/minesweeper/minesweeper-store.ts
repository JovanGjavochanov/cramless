// Minesweeper's options, records and last games: the same pattern as the other
// stores (private signals, read-only views, saved on every change).
import { inject, Service, signal } from '@angular/core';
import { StorageService } from '../../core/storage';
import { addResult, Best, GameResult } from './results';
import {
  DEFAULT_SETTINGS,
  GameSettings,
  parseRecords,
  parseSettings,
  SavedRecords,
} from './saved-game-data';

const SETTINGS_KEY = 'minesweeper-settings';
const RECORDS_KEY = 'minesweeper-records';
const RECENT_GAMES = 20;
const NO_RECORDS: SavedRecords = { records: {}, recent: [] };

@Service()
export class MinesweeperStore {
  readonly #storage = inject(StorageService);

  readonly #loadedSettings = this.#storage.read(SETTINGS_KEY, parseSettings);
  readonly #loadedRecords = this.#storage.read(RECORDS_KEY, parseRecords);

  // Options that can't be read just go back to the defaults.
  readonly #settings = signal(
    this.#loadedSettings.status === 'ok' ? this.#loadedSettings.value : DEFAULT_SETTINGS,
  );
  readonly #saved = signal(
    this.#loadedRecords.status === 'ok' ? this.#loadedRecords.value : NO_RECORDS,
  );
  readonly #saveFailed = signal(false);

  readonly settings = this.#settings.asReadonly();
  readonly saved = this.#saved.asReadonly();
  readonly saveFailed = this.#saveFailed.asReadonly();
  readonly recordsStatus = this.#loadedRecords.status;

  updateSettings(changes: Partial<GameSettings>): void {
    this.#settings.update((s) => ({ ...s, ...changes }));
    this.#saveFailed.set(!this.#storage.write(SETTINGS_KEY, this.#settings()));
  }

  /** Saves a finished game and says which records it beat. */
  add(result: GameResult): Best[] {
    const { records, bests } = addResult(this.#saved().records, result);
    this.#commit({
      records,
      recent: [result, ...this.#saved().recent].slice(0, RECENT_GAMES),
    });
    return bests;
  }

  /** Back to the first run, for "delete everything" on the settings page. */
  reset(): void {
    this.updateSettings(DEFAULT_SETTINGS);
    this.#commit(NO_RECORDS);
  }

  #commit(next: SavedRecords): void {
    this.#saved.set(next);
    this.#saveFailed.set(!this.#storage.write(RECORDS_KEY, next));
  }
}
