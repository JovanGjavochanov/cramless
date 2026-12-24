import { DOCUMENT } from '@angular/common';
import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DailyGames } from './daily-games';
import { MinesweeperGame } from './minesweeper/minesweeper-game';
import { clockText } from './timer';
import { TimerService } from './timer-service';

/**
 * The relax zone. The route guard only lets the user in during a running
 * break. When it ends, this page sends them back to the timer, unless a game
 * has begun: that one may be finished, and the next new board sends them back.
 */
@Component({
  selector: 'app-relax-page',
  imports: [RouterLink, DailyGames, MinesweeperGame],
  host: { '(document:visibilitychange)': 'hidden.set(document.hidden)' },
  template: `
    <div class="page-head">
      <h1>Relax zone</h1>
      <a class="button secondary small" routerLink="/focus">Back to the timer</a>
    </div>
    @if (breakOn()) {
      <p>
        Your break ends in <strong>{{ left() }}</strong>. Then it's back to the timer, but you can
        finish a Minesweeper game you've started.
      </p>
    }
    <!-- Always on the page, so a screen reader announces the text when it appears. -->
    <p role="status">
      @if (!breakOn()) {
        Your break is over. You can finish this game, then go back to the timer. A new game has to
        wait for the next break.
      }
    </p>

    <section class="card" aria-labelledby="game-title">
      <h2 id="game-title">Minesweeper</h2>
      <app-minesweeper-game />
    </section>

    @if (breakOn()) {
      <section class="card" aria-labelledby="daily-title">
        <h2 id="daily-title">Daily puzzles</h2>
        <p class="hint">
          A new one every day, free and without an account: just close any sign-up message. They
          open in a new tab, and this tab's title tells you when your break is over.
        </p>
        <app-daily-games />
      </section>
    }
  `,
})
export class RelaxPage {
  readonly #timer = inject(TimerService);
  readonly #router = inject(Router);

  protected readonly document = inject(DOCUMENT);
  /** The student is in another tab, e.g. playing one of the daily puzzles. */
  protected readonly hidden = signal(this.document.hidden);
  private readonly game = viewChild(MinesweeperGame);

  protected readonly breakOn = this.#timer.relaxOpen;
  protected readonly left = computed(() => clockText(this.#timer.remainingMs()));

  constructor() {
    // The guard checks only on the way in; this closes the zone after the break,
    // at once or as soon as the user leaves the board they were playing. In a hidden
    // tab it waits: a new page would replace the tab title that says the break is over.
    effect(() => {
      if (!this.breakOn() && !this.hidden() && !this.game()?.begun()) {
        void this.#router.navigate(['/focus']);
      }
    });
  }
}
