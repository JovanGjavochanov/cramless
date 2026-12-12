// When the user can study: the same store pattern as CourseStore (private
// signal, read-only views, immutable updates, saved on every change). The add
// methods check the rules first, so overlapping blocks or a block past midnight
// never get in, whichever part of the app adds them.
import { computed, inject, Service, signal } from '@angular/core';
import { Availability, AvailabilityBlock, BusyDay, CalendarPeriod } from '../core/models';
import { StorageService } from '../core/storage';
import { parseAvailability } from '../data/parse-preset';
import { blockProblem, busyDayProblem, sortBlocks } from './availability-rules';

const STORAGE_KEY = 'availability';

const EMPTY: Availability = { blocks: [], busyDays: [], calendar: [] };

/** What an add method did: added it, or refused it with a message for the user. */
export type AddResult = { ok: true } | { ok: false; problem: string };

@Service()
export class AvailabilityStore {
  readonly #storage = inject(StorageService);

  readonly #saved = this.#storage.read(STORAGE_KEY, parseAvailability);

  readonly #availability = signal<Availability>(
    this.#saved.status === 'ok' ? this.#saved.value : EMPTY,
  );
  readonly #saveFailed = signal(false);

  /** Weekly free blocks, Monday to Sunday, earliest first. */
  readonly blocks = computed(() => sortBlocks(this.#availability().blocks));
  /** Busy days in date order (ISO dates sort as text). */
  readonly busyDays = computed(() =>
    [...this.#availability().busyDays].sort((a, b) => a.date.localeCompare(b.date)),
  );
  /** The university's holidays, breaks and exam weeks, in date order. */
  readonly calendar = computed(() =>
    [...this.#availability().calendar].sort((a, b) => a.start.localeCompare(b.start)),
  );

  readonly loadStatus = this.#saved.status;
  readonly loadErrors = this.#saved.status === 'corrupt' ? this.#saved.errors : [];
  readonly saveFailed = this.#saveFailed.asReadonly();

  addBlock(block: Omit<AvailabilityBlock, 'id'>): AddResult {
    const current = this.#availability();
    const problem = blockProblem(block, current.blocks);
    if (problem !== null) {
      return { ok: false, problem };
    }
    this.#commit({ ...current, blocks: [...current.blocks, { ...block, id: crypto.randomUUID() }] });
    return { ok: true };
  }

  removeBlock(id: string): void {
    const current = this.#availability();
    this.#commit({ ...current, blocks: current.blocks.filter((block) => block.id !== id) });
  }

  addBusyDay(day: BusyDay): AddResult {
    const current = this.#availability();
    const problem = busyDayProblem(day.date, current.busyDays);
    if (problem !== null) {
      return { ok: false, problem };
    }
    this.#commit({ ...current, busyDays: [...current.busyDays, day] });
    return { ok: true };
  }

  removeBusyDay(date: string): void {
    const current = this.#availability();
    this.#commit({ ...current, busyDays: current.busyDays.filter((day) => day.date !== date) });
  }

  /** Replaces the university calendar, e.g. when starting from a preset. Keeps the user's own times. */
  setCalendar(calendar: CalendarPeriod[]): void {
    this.#commit({ ...this.#availability(), calendar: [...calendar] });
  }

  /** Replaces everything at once, e.g. when importing a backup. */
  replaceAll(availability: Availability): void {
    this.#commit({
      blocks: [...availability.blocks],
      busyDays: [...availability.busyDays],
      calendar: [...availability.calendar],
    });
  }

  #commit(next: Availability): void {
    this.#availability.set(next);
    this.#saveFailed.set(!this.#storage.write(STORAGE_KEY, next));
  }
}
