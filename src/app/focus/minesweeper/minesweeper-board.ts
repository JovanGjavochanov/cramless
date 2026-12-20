import { Component, computed, ElementRef, signal, viewChildren } from '@angular/core';
import { BEGINNER, Cell, minesLeft, newGame, reveal, toggleFlag } from './minesweeper';

/**
 * Minesweeper for the relax zone. Every cell is a button, so it works with a
 * mouse, a touch screen and a keyboard. Only one cell is in the tab order
 * (a "roving tabindex"): Tab reaches the board once, the arrow keys move
 * around it, Enter or Space opens a cell and F flags it.
 */
@Component({
  selector: 'app-minesweeper-board',
  template: `
    <div class="bar">
      <p>Mines left: {{ left() }}</p>
      <button
        type="button"
        class="secondary"
        [attr.aria-pressed]="flagMode()"
        (click)="flagMode.set(!flagMode())"
      >
        Flag mode
      </button>
      <button type="button" class="secondary" (click)="restart()">New game</button>
    </div>

    <p id="board-help" class="hint">
      Arrow keys move, Enter or Space opens a cell, F puts a flag on it. Right-click or flag mode
      flags with a mouse or a finger.
    </p>

    <table aria-describedby="board-help" (keydown)="onKey($event)">
      <caption class="visually-hidden">
        Minesweeper,
        {{
          game().rows
        }}
        by
        {{
          game().cols
        }}
      </caption>
      <tbody>
        @for (row of rowIndices(); track row) {
          <tr>
            @for (col of colIndices(); track col) {
              @let i = row * game().cols + col;
              @let cell = game().cells[i];
              <td>
                <button
                  #cellButton
                  type="button"
                  class="cell"
                  [class.open]="cell.open"
                  [class.mine]="cell.open && cell.mine"
                  [attr.data-around]="cell.open && !cell.mine ? cell.around : null"
                  [tabindex]="i === active() ? 0 : -1"
                  [attr.aria-label]="label(cell, row, col)"
                  (click)="choose(i)"
                  (contextmenu)="flag(i, $event)"
                  (focus)="active.set(i)"
                >
                  {{ symbol(cell) }}
                </button>
              </td>
            }
          </tr>
        }
      </tbody>
    </table>

    <p role="status">{{ statusText() }}</p>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.75rem;
    }
    p {
      margin: 0;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    .secondary {
      color: var(--text);
      background: transparent;
      border: 1px solid var(--text-muted);
    }
    .secondary[aria-pressed='true'] {
      color: var(--bg);
      background: var(--text);
    }
    .hint {
      color: var(--text-muted);
    }
    table {
      border-collapse: collapse;
    }
    td {
      padding: 1px;
    }
    .cell {
      /* 2.25rem fits 8 columns on a 320px phone, and stays a usable touch target. */
      width: 2.25rem;
      height: 2.25rem;
      padding: 0;
      font-weight: 700;
      color: var(--text);
      background: var(--border);
      border: 1px solid var(--text-muted);
      border-radius: 0.25rem;
    }
    .cell.open {
      background: transparent;
      border-color: var(--border);
    }
    .cell.mine {
      color: var(--danger);
    }
  `,
})
export class MinesweeperBoard {
  readonly game = signal(newGame(BEGINNER.rows, BEGINNER.cols, BEGINNER.mines));
  /** The cell in the tab order, and where the arrow keys move from. */
  readonly active = signal(0);
  readonly flagMode = signal(false);

  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('cellButton');

  protected readonly rowIndices = computed(() => [...Array(this.game().rows).keys()]);
  protected readonly colIndices = computed(() => [...Array(this.game().cols).keys()]);
  protected readonly left = computed(() => minesLeft(this.game()));
  protected readonly statusText = computed(() => {
    switch (this.game().status) {
      case 'won':
        return 'You won! Every safe cell is open.';
      case 'lost':
        return 'Boom, that was a mine. Press New game to try again.';
      default:
        return '';
    }
  });

  /** A click or Enter: opens the cell, or flags it in flag mode. */
  choose(index: number): void {
    if (this.flagMode()) {
      this.game.update((g) => toggleFlag(g, index));
    } else {
      this.game.update((g) => reveal(g, index, Math.random));
    }
  }

  flag(index: number, event?: Event): void {
    event?.preventDefault(); // no browser menu on right-click
    this.game.update((g) => toggleFlag(g, index));
  }

  restart(): void {
    const { rows, cols, mines } = BEGINNER;
    this.game.set(newGame(rows, cols, mines));
  }

  onKey(event: KeyboardEvent): void {
    const { rows, cols } = this.game();
    const row = Math.floor(this.active() / cols);
    const col = this.active() % cols;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [Math.max(0, row - 1), col],
      ArrowDown: [Math.min(rows - 1, row + 1), col],
      ArrowLeft: [row, Math.max(0, col - 1)],
      ArrowRight: [row, Math.min(cols - 1, col + 1)],
      Home: [row, 0],
      End: [row, cols - 1],
    };
    const to = moves[event.key];
    if (to) {
      event.preventDefault(); // don't scroll the page
      this.active.set(to[0] * cols + to[1]);
      this.buttons()[this.active()]?.nativeElement.focus();
    } else if (event.key === 'f' || event.key === 'F') {
      this.flag(this.active());
    }
    // Enter and Space already click the focused button.
  }

  protected symbol(cell: Cell): string {
    if (cell.flagged) {
      return '⚑';
    }
    if (!cell.open) {
      return '';
    }
    return cell.mine ? '✹' : cell.around === 0 ? '' : String(cell.around);
  }

  /** What a screen reader says for a cell; the symbols alone mean nothing to it. */
  protected label(cell: Cell, row: number, col: number): string {
    const where = `Row ${row + 1}, column ${col + 1}`;
    if (cell.flagged) {
      return `${where}, flagged`;
    }
    if (!cell.open) {
      return `${where}, closed`;
    }
    if (cell.mine) {
      return `${where}, mine`;
    }
    return `${where}, ${cell.around === 0 ? 'no' : cell.around} ${cell.around === 1 ? 'mine' : 'mines'} around`;
  }
}
