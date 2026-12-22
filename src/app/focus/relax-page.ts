import { Component, computed, effect, inject, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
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
  imports: [RouterLink, MinesweeperGame],
  template: `
    <h1>Relax zone</h1>
    @if (breakOn()) {
      <p>
        Break time left: <strong>{{ left() }}</strong>. When it's over you'll go back to the
        <a routerLink="/focus">timer</a>, or finish the game you're in first.
      </p>
    }
    <!-- Always on the page, so a screen reader announces the text when it appears. -->
    <p role="status">
      @if (!breakOn()) {
        Your break is over. You can finish this game, then go back to the
        <a routerLink="/focus">timer</a>. A new game has to wait for the next break.
      }
    </p>

    <section aria-labelledby="game-title">
      <h2 id="game-title">Minesweeper</h2>
      <app-minesweeper-game />
    </section>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr); /* a wide board scrolls, not the page */
      gap: 1rem;
    }
    h1,
    h2,
    p {
      margin: 0;
    }
    section {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0.75rem;
    }
  `,
})
export class RelaxPage {
  readonly #timer = inject(TimerService);
  readonly #router = inject(Router);

  private readonly game = viewChild(MinesweeperGame);

  protected readonly breakOn = this.#timer.relaxOpen;
  protected readonly left = computed(() => clockText(this.#timer.remainingMs()));

  constructor() {
    // The guard checks only on the way in; this closes the zone after the break,
    // at once or as soon as the user leaves the board they were playing.
    effect(() => {
      if (!this.breakOn() && !this.game()?.begun()) {
        void this.#router.navigate(['/focus']);
      }
    });
  }
}
