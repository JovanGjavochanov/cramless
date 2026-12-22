// One player's game as it's being played: the board, the clock, the clicks and
// the moves for the replay. The rules themselves are in minesweeper.ts.
// Provided by the game component, not app-wide, so it ends when that closes.
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { TODAY } from '../../core/today';
import { CLOCK } from '../timer-service';
import {
  boardValue,
  Game,
  Level,
  LEVELS,
  minesLeft,
  newGame,
  placeMines,
  sameBoard,
  toggleFlag,
} from './minesweeper';
import { MinesweeperStore } from './minesweeper-store';
import { applyMove, Move, replayDelay, replayTo } from './replay';
import { Best, GameResult } from './results';
import { findHint, Hint, placeWithoutGuessing } from './solver';

/** Looking for a no-guessing board may take this long before giving up. */
const SEARCH_MS = 1500;

/** Why a game doesn't count for the records, or null when it does. */
export type NotCounted = 'hint' | 'continued' | 'same-board' | null;

@Injectable()
export class MinesweeperSession {
  readonly #store = inject(MinesweeperStore);
  readonly #clock = inject(CLOCK);
  readonly #today = inject(TODAY);

  readonly #game = signal(this.#emptyBoard());
  readonly #moves = signal<readonly Move[]>([]);
  readonly #clicks = signal(0);
  /** When the clock started (ms). Continuing after a loss moves it on, so that pause isn't counted. */
  readonly #startedAt = signal<number | null>(null);
  readonly #stoppedMs = signal<number | null>(null);
  readonly #now = signal(0);
  readonly #notCounted = signal<NotCounted>(null);
  readonly #needsGuess = signal(false);
  readonly #result = signal<GameResult | null>(null);
  readonly #bests = signal<readonly Best[]>([]);
  readonly #hint = signal<Hint | null>(null);
  readonly #replayStep = signal<number | null>(null);
  readonly #replaying = signal(false);
  /** The board just before the losing move, for "continue". */
  #beforeLoss: Game | null = null;
  #ticking: ReturnType<typeof setInterval> | null = null;
  #replayTimer: ReturnType<typeof setTimeout> | null = null;

  /** The board to show: the game, or the replay's step while one is open. */
  readonly board = computed(() => {
    const step = this.#replayStep();
    return step === null ? this.#game() : replayTo(this.#game(), this.#moves(), step);
  });
  readonly status = computed(() => this.#game().status);
  readonly finished = computed(() => this.status() === 'won' || this.status() === 'lost');
  /** Whether this board has been played on. A new board, or the same one again, hasn't yet. */
  readonly begun = computed(() => this.status() !== 'ready' && this.moveCount() > 0);
  readonly minesLeft = computed(() => minesLeft(this.board()));
  readonly elapsedMs = computed(() => {
    const step = this.#replayStep();
    if (step !== null) {
      return step === 0 ? 0 : this.#moves()[step - 1].at;
    }
    const startedAt = this.#startedAt();
    return this.#stoppedMs() ?? (startedAt === null ? 0 : Math.max(0, this.#now() - startedAt));
  });
  readonly moveCount = computed(() => this.#moves().length);
  readonly notCounted = this.#notCounted.asReadonly();
  /** True when no-guessing was on, but no such board was found in time. */
  readonly needsGuess = this.#needsGuess.asReadonly();
  readonly result = this.#result.asReadonly();
  readonly bests = this.#bests.asReadonly();
  readonly hint = this.#hint.asReadonly();
  readonly replayStep = this.#replayStep.asReadonly();
  readonly replaying = this.#replaying.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#stopTicking();
      this.pauseReplay();
    });
  }

  /** A new board: an empty one of the chosen level, unless a board is given. */
  restart(board = this.#emptyBoard()): void {
    this.#begin(board, null);
  }

  /** The same mines again. Knowing them makes it unfair, so it doesn't count. */
  playAgain(): void {
    if (this.status() !== 'ready') {
      this.#begin(sameBoard(this.#game()), 'same-board');
    }
  }

  /** A click on a cell: opens it, or chords when it's an open number and `mayChord`. */
  open(index: number, mayChord: boolean): void {
    if (this.finished()) {
      return;
    }
    const open = this.#game().cells[index].open;
    if (open && !mayChord) {
      this.#clicks.update((n) => n + 1); // a wasted click still costs efficiency
      return;
    }
    this.#move(open ? 'chord' : 'open', index);
  }

  flag(index: number): void {
    if (!this.finished()) {
      this.#move('flag', index);
    }
  }

  /** Points at something certain. A game with a hint in it doesn't count. */
  showHint(): void {
    if (this.status() === 'playing') {
      this.#hint.set(findHint(this.#game()));
      this.#notCounted.update((reason) => reason ?? 'hint');
    }
  }

  /** After a loss: goes back one move, with the mines that were hit flagged. */
  continueAfterLoss(): void {
    const before = this.#beforeLoss;
    if (this.status() !== 'lost' || before === null) {
      return;
    }
    const at = this.#stoppedMs() ?? 0;
    const hit = this.#game().hit;
    this.closeReplay();
    this.#game.set(hit.reduce(toggleFlag, before));
    this.#moves.update((moves) => [
      ...moves.slice(0, -1), // without the losing move
      ...hit.map((index): Move => ({ kind: 'flag', index, at })),
    ]);
    this.#notCounted.set('continued');
    this.#result.set(null);
    this.#bests.set([]);
    this.#stoppedMs.set(null);
    this.#startClock(at);
  }

  /** Opens the replay at a move, or moves it there. Only for a finished game. */
  showReplay(step: number): void {
    this.pauseReplay();
    if (this.finished()) {
      this.#replayStep.set(Math.min(this.moveCount(), Math.max(0, step)));
    }
  }

  /** Plays the moves at the speed they were made, from the start if it was at the end. */
  playReplay(): void {
    const step = this.#replayStep() ?? 0;
    this.showReplay(step >= this.moveCount() ? 0 : step);
    if (this.finished()) {
      this.#replaying.set(true);
      this.#scheduleReplay();
    }
  }

  pauseReplay(): void {
    if (this.#replayTimer !== null) {
      clearTimeout(this.#replayTimer);
      this.#replayTimer = null;
    }
    this.#replaying.set(false);
  }

  closeReplay(): void {
    this.pauseReplay();
    this.#replayStep.set(null);
  }

  #scheduleReplay(): void {
    const step = this.#replayStep();
    if (step === null || step >= this.moveCount()) {
      this.pauseReplay();
      return;
    }
    this.#replayTimer = setTimeout(
      () => {
        this.#replayStep.set(step + 1);
        this.#scheduleReplay();
      },
      replayDelay(this.#moves(), step),
    );
  }

  #emptyBoard(): Game {
    const { level, custom } = this.#store.settings();
    return newGame(level === 'custom' ? custom : LEVELS[level]);
  }

  #begin(board: Game, notCounted: NotCounted): void {
    this.closeReplay();
    this.#stopTicking();
    this.#beforeLoss = null;
    this.#game.set(board);
    this.#moves.set([]);
    this.#clicks.set(0);
    this.#startedAt.set(null);
    this.#stoppedMs.set(null);
    this.#notCounted.set(notCounted);
    this.#needsGuess.set(false);
    this.#result.set(null);
    this.#bests.set([]);
    this.#hint.set(null);
  }

  #move(kind: Move['kind'], index: number): void {
    let before = this.#game();
    if (kind === 'open' && before.cells[index].flagged) {
      return; // rule 3; not counted as a click, as it's usually a slip
    }
    if (kind === 'open' && before.status === 'ready') {
      before = this.#place(before, index);
    }
    if (kind !== 'flag' && this.#startedAt() === null) {
      this.#startClock(0);
    }
    this.#clicks.update((n) => n + 1);
    this.#hint.set(null);
    this.#now.set(this.#clock());

    const move: Move = { kind, index, at: this.elapsedMs() };
    const after = applyMove(before, move);
    if (after === before) {
      return;
    }
    this.#moves.update((moves) => [...moves, move]);
    this.#game.set(after);
    if (after.status === 'won' || after.status === 'lost') {
      this.#beforeLoss = after.status === 'lost' ? before : null;
      this.#finish(after);
    }
  }

  /** Places the mines around the first click, without guesses if that's on. */
  #place(board: Game, index: number): Game {
    if (this.#store.settings().noGuessing) {
      // The real clock, not CLOCK: a test's clock stands still, and this would never stop.
      const stopAt = performance.now() + SEARCH_MS;
      const found = placeWithoutGuessing(
        board,
        index,
        Math.random,
        () => performance.now() > stopAt,
      );
      if (found !== null) {
        return found;
      }
      this.#needsGuess.set(true);
    }
    return placeMines(board, index, Math.random);
  }

  #finish(game: Game): void {
    this.#stoppedMs.set(this.elapsedMs());
    this.#stopTicking();
    const { level, noGuessing } = this.#store.settings();
    const result: GameResult = {
      date: this.#today,
      level,
      noGuessing: noGuessing && !this.#needsGuess(),
      won: game.status === 'won',
      timeMs: this.elapsedMs(),
      boardValue: boardValue(game),
      clicks: this.#clicks(),
    };
    this.#result.set(result);
    if (this.#notCounted() === null) {
      this.#bests.set(this.#store.add(result));
    }
  }

  /** Starts the clock as if `elapsed` ms had already passed. */
  #startClock(elapsed: number): void {
    const now = this.#clock();
    this.#now.set(now);
    this.#startedAt.set(now - elapsed);
    this.#ticking ??= setInterval(() => this.#now.set(this.#clock()), 200);
  }

  #stopTicking(): void {
    if (this.#ticking !== null) {
      clearInterval(this.#ticking);
      this.#ticking = null;
    }
  }
}
