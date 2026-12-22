import { Component, computed, effect, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MinesweeperGame } from './minesweeper/minesweeper-game';
import { clockText } from './timer';
import { TimerService } from './timer-service';

/**
 * The relax zone. The route guard only lets the user in during a running
 * break, and this page sends them back to the timer the moment it ends,
 * which also ends the game (it's destroyed with the page).
 */
@Component({
  selector: 'app-relax-page',
  imports: [RouterLink, MinesweeperGame],
  template: `
    <h1>Relax zone</h1>
    <p>
      Break time left: <strong>{{ left() }}</strong>. When it's over you'll go back to the
      <a routerLink="/focus">timer</a>.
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

  protected readonly left = computed(() => clockText(this.#timer.remainingMs()));

  constructor() {
    // The guard checks only on the way in; this closes the zone when the break ends.
    effect(() => {
      if (!this.#timer.relaxOpen()) {
        void this.#router.navigate(['/focus']);
      }
    });
  }
}
