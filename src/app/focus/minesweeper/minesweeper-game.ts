import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { CustomBoardForm } from './custom-board-form';
import { GameOptions } from './game-options';
import { GameRecords } from './game-records';
import { BoardSize, Level, LEVEL_NAMES } from './minesweeper';
import { CellClick, MinesweeperBoard } from './minesweeper-board';
import { MinesweeperSession, NotCounted } from './minesweeper-session';
import { MinesweeperStore } from './minesweeper-store';
import { Best, efficiency, MIN_BOARD_VALUE, speed } from './results';

const BEST_NAMES: Record<Best, string> = {
  time: 'best time',
  speed: 'best 3BV/s',
  efficiency: 'best efficiency',
  streak: 'longest win streak',
};

const NOT_COUNTED: Record<Exclude<NotCounted, null>, string> = {
  hint: "You used a hint, so this game doesn't count for your records.",
  continued: "You continued after a mine, so this game doesn't count for your records.",
  'same-board': "You've seen this board before, so this game doesn't count for your records.",
};

/** Minesweeper: the levels, the board with its counters, and everything around it. */
@Component({
  selector: 'app-minesweeper-game',
  imports: [MinesweeperBoard, CustomBoardForm, GameOptions, GameRecords, DecimalPipe, PercentPipe],
  providers: [MinesweeperSession],
  host: { '(keydown)': 'onKey($event)' },
  template: `
    <div class="row" role="group" aria-label="Level">
      @for (level of levels; track level) {
        <button
          type="button"
          class="secondary small"
          [attr.aria-pressed]="settings().level === level"
          (click)="setLevel(level)"
        >
          {{ levelNames[level] }}
        </button>
      }
    </div>
    <label class="check">
      <input
        type="checkbox"
        #noGuessing
        [checked]="settings().noGuessing"
        (change)="setNoGuessing(noGuessing.checked)"
      />
      No guessing: only boards that logic alone can finish
    </label>
    @if (settings().level === 'custom') {
      <app-custom-board-form [board]="settings().custom" (saved)="setCustom($event)" />
    }

    <div class="frame">
      <div class="counters">
        <p class="counter">
          <span class="visually-hidden">Mines left: </span>
          <span aria-hidden="true">⚑ </span>{{ session.minesLeft() }}
        </p>
        <button type="button" class="face" aria-label="New game" (click)="newGame()">
          {{ face() }}
        </button>
        <p class="counter">
          @if (settings().showTimer) {
            <span class="visually-hidden">Seconds: </span>{{ seconds() }}
            <span aria-hidden="true">s</span>
          }
        </p>
      </div>
      <app-minesweeper-board
        [game]="session.board()"
        [chording]="settings().chording"
        [cellSize]="settings().cellSize"
        [cellStyle]="settings().cellStyle"
        [highlight]="settings().highlight"
        [hinted]="hinted()"
        [(active)]="active"
        [(pressed)]="pressed"
        (opened)="choose($event)"
        (flagged)="session.flag($event)"
        (auxclick)="onMiddleClick($event)"
      />
    </div>

    <div class="row">
      <button
        type="button"
        class="secondary small"
        [attr.aria-pressed]="flagMode()"
        (click)="flagMode.set(!flagMode())"
      >
        ⚑ Flag mode
      </button>
      @if (session.finished()) {
        <button type="button" class="secondary small" (click)="session.playAgain()">
          Same board again
        </button>
        @if (session.status() === 'lost') {
          <button type="button" class="secondary small" (click)="continueGame()">
            Continue anyway
          </button>
        }
        @if (session.replayStep() === null) {
          <button type="button" class="secondary small" (click)="session.playReplay()">
            Watch replay
          </button>
        }
      } @else {
        <!-- A hint needs an open cell to reason from, so not before the first click. -->
        <button
          type="button"
          class="secondary small"
          [disabled]="session.status() !== 'playing'"
          (click)="hint()"
        >
          Hint
        </button>
      }
    </div>

    <p role="status" class="status">{{ message() }}</p>

    <!-- Compared with null: step 0, the closed board, is a step too. -->
    @if (session.replayStep() !== null) {
      <div class="replay" role="group" aria-label="Replay">
        <label for="replay-step">
          Replay: move {{ session.replayStep() }} of {{ session.moveCount() }}
        </label>
        <input
          id="replay-step"
          type="range"
          min="0"
          #slider
          [max]="session.moveCount()"
          [value]="session.replayStep()"
          (input)="session.showReplay(slider.valueAsNumber)"
        />
        <div class="row">
          @if (session.replaying()) {
            <button type="button" class="secondary small" (click)="session.pauseReplay()">
              Pause
            </button>
          } @else {
            <button type="button" class="secondary small" (click)="session.playReplay()">
              Play
            </button>
          }
          <button type="button" class="secondary small" (click)="session.closeReplay()">
            Close replay
          </button>
        </div>
      </div>
    }

    @if (session.result(); as result) {
      <section aria-labelledby="result-title" class="result">
        <h3 id="result-title">{{ result.won ? 'Won' : 'Lost' }}</h3>
        @if (bests().length > 0) {
          <p class="best">New {{ bests().join(', ') }}!</p>
        }
        <dl>
          <div>
            <dt>Time</dt>
            <dd>{{ result.timeMs / 1000 | number: '1.3-3' }} s</dd>
          </div>
          <div>
            <dt>3BV</dt>
            <dd>{{ result.boardValue }}</dd>
          </div>
          @if (result.won) {
            <div>
              <dt>3BV/s</dt>
              <dd>{{ speed(result) | number: '1.2-2' }}</dd>
            </div>
            <div>
              <dt>Efficiency</dt>
              <dd>{{ efficiency(result) | percent }}</dd>
            </div>
          }
          <div>
            <dt>Clicks</dt>
            <dd>{{ result.clicks }}</dd>
          </div>
        </dl>
        @if (note(); as text) {
          <p class="hint">{{ text }}</p>
        }
      </section>
    }

    <details>
      <summary>Records and last games</summary>
      <app-game-records />
    </details>
    <details>
      <summary>Options</summary>
      <app-game-options />
    </details>
    <details>
      <summary>How to play</summary>
      <ul>
        <li>
          A number says how many mines are in the 8 cells around it. Open every cell without a mine
          to win. The first cell you open is always safe.
        </li>
        <li>
          Right-click, F or flag mode puts a flag on a cell you think is a mine. Flags are optional.
        </li>
        <li>
          Chording: click an open number that has all its flags, and the rest of the cells around it
          open at once. A wrong flag there costs you the game.
        </li>
        <li>
          Keyboard: arrow keys move, Enter or Space opens or chords, F flags. N starts a new game, R
          plays the same board again, H gives a hint, C continues after a mine.
        </li>
        <li>
          3BV is the fewest clicks that clear a board without chording. 3BV/s is your speed whatever
          the board, and efficiency is 3BV divided by your clicks.
        </li>
      </ul>
    </details>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr); /* lets the board scroll instead of the page */
      gap: 0.75rem;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .secondary[aria-pressed='true'] {
      color: var(--bg);
      background: var(--text);
    }
    .frame {
      width: fit-content;
      max-width: 100%;
      background: var(--inset);
      border: 1px solid var(--border);
      border-radius: var(--radius-small);
    }
    .counters {
      display: grid;
      grid-template-columns: 1fr auto 1fr; /* keeps the face in the middle */
      align-items: center;
      padding: 0.5rem 0.75rem;
      border-bottom: 1px solid var(--border);
    }
    .counter {
      font-size: 1.25rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .counter:last-child {
      text-align: right;
    }
    .face {
      padding: 0.125rem 0.5rem;
      font-size: 1.5rem;
      line-height: 1.4;
      background: var(--surface);
      border: 1px solid var(--border-strong);
    }
    .status {
      min-height: 1.5em; /* so the page doesn't jump when a message appears */
    }
    .result,
    .replay {
      display: grid;
      gap: 0.5rem;
    }
    .best {
      font-weight: 700;
      color: var(--ok);
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;
    }
    dt,
    .hint {
      color: var(--text-muted);
    }
    dd {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .replay {
      max-width: 32rem;
    }
    summary {
      width: fit-content;
      padding-block: 0.25rem;
      font-weight: 600;
      cursor: pointer;
    }
    details[open] > summary {
      margin-bottom: 0.5rem;
    }
  `,
})
export class MinesweeperGame {
  protected readonly session = inject(MinesweeperSession);
  readonly #store = inject(MinesweeperStore);
  /** For the relax page: a game that has begun may be finished after the break. */
  readonly begun = this.session.begun;
  private readonly board = viewChild.required(MinesweeperBoard);

  protected readonly settings = this.#store.settings;
  protected readonly active = signal(0);
  protected readonly pressed = signal<number | null>(null);
  protected readonly flagMode = signal(false);

  protected readonly levels: readonly Level[] = ['beginner', 'intermediate', 'expert', 'custom'];
  protected readonly levelNames = LEVEL_NAMES;
  protected readonly speed = speed;
  protected readonly efficiency = efficiency;

  protected readonly seconds = computed(() => Math.floor(this.session.elapsedMs() / 1000));
  protected readonly face = computed(() => {
    switch (this.session.status()) {
      case 'won':
        return '😎';
      case 'lost':
        return '😵';
      default:
        return this.pressed() === null ? '🙂' : '😮';
    }
  });
  protected readonly hinted = computed(() => {
    const hint = this.session.hint();
    return hint === null || hint.kind === 'unknown' ? null : hint.index;
  });
  protected readonly bests = computed(() => this.session.bests().map((best) => BEST_NAMES[best]));

  /** Read out when it changes: hints, and how the game ended. */
  protected readonly message = computed(() => {
    const hint = this.session.hint();
    if (hint !== null) {
      if (hint.kind === 'unknown') {
        return "I can't find a cell that's certain here, so you may have to guess.";
      }
      const { cols } = this.session.board();
      const where = `Row ${Math.floor(hint.index / cols) + 1}, column ${(hint.index % cols) + 1}`;
      switch (hint.kind) {
        case 'safe':
          return `${where} is safe.`;
        case 'mine':
          return `${where} is a mine.`;
        case 'wrong-flag':
          return `${where} has a flag, but it's safe.`;
      }
    }
    switch (this.session.status()) {
      case 'won':
        return 'You won! Every safe cell is open.';
      case 'lost':
        return 'Boom, that was a mine.';
      default:
        return this.session.needsGuess()
          ? 'No board like this without guessing was found, so this one may need a guess.'
          : '';
    }
  });

  /** Why a result isn't in the records, if it isn't. */
  protected readonly note = computed(() => {
    const reason = this.session.notCounted();
    const result = this.session.result();
    if (reason !== null) {
      return NOT_COUNTED[reason];
    }
    if (result === null) {
      return null;
    }
    if (result.level === 'custom') {
      return 'Custom boards have no records, but this game is in your last games.';
    }
    const least = MIN_BOARD_VALUE[result.level];
    return result.won && result.boardValue < least
      ? `A lucky board: below a 3BV of ${least}, the time and speed don't count as records.`
      : null;
  });

  protected newGame(): void {
    this.active.set(0);
    this.session.restart();
  }

  protected setLevel(level: Level): void {
    this.#store.updateSettings({ level });
    this.newGame();
  }

  protected setNoGuessing(noGuessing: boolean): void {
    this.#store.updateSettings({ noGuessing });
    this.newGame();
  }

  protected setCustom(custom: BoardSize): void {
    this.#store.updateSettings({ custom });
    this.newGame();
  }

  protected choose({ index, chord }: CellClick): void {
    // In flag mode an open number still chords: there's nothing to flag on it.
    if (this.flagMode() && !this.session.board().cells[index].open) {
      this.session.flag(index);
    } else {
      this.session.open(index, chord);
    }
  }

  /** Shows the hint and moves the focus to its cell, ready to open or flag. */
  protected hint(): void {
    this.session.showHint();
    const index = this.hinted();
    if (index !== null) {
      this.board().focusCell(index);
    }
  }

  /** The button pressed disappears, so the focus goes to the mine that was hit. */
  protected continueGame(): void {
    const [hit] = this.session.board().hit;
    this.session.continueAfterLoss();
    this.board().focusCell(hit ?? this.active());
  }

  protected onMiddleClick(event: MouseEvent): void {
    if (event.button === 1 && this.settings().middleClickNewGame) {
      this.newGame();
    }
  }

  protected onKey(event: KeyboardEvent): void {
    const typing =
      event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement;
    if (!this.settings().hotkeys || typing || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    switch (event.key.toLowerCase()) {
      case 'n':
        return this.newGame();
      case 'r':
        return this.session.playAgain();
      case 'h':
        return this.hint();
      case 'c':
        return this.session.status() === 'lost' ? this.continueGame() : undefined;
    }
  }
}
