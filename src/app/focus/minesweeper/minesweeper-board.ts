import { Component, computed, ElementRef, input, model, output, viewChildren } from '@angular/core';
import { Cell, chordTargets, Game, neighbours } from './minesweeper';
import { CellStyle, Chording } from './saved-game-data';

/** A click on a cell, and whether it may chord if the cell is an open number. */
export interface CellClick {
  index: number;
  chord: boolean;
}

/**
 * The grid of cells. It shows a game and says what the user did; the session
 * decides what that means. Every cell is a button, so it works with a mouse, a
 * touch screen and a keyboard. Only one cell is in the tab order (a "roving
 * tabindex"): Tab reaches the board once, the arrow keys move around it, Enter
 * or Space opens a cell and F flags it.
 */
@Component({
  selector: 'app-minesweeper-board',
  host: {
    '[style.--cell]': 'cellSize() + "px"',
    '(document:mouseup)': 'pressed.set(null)',
  },
  template: `
    <table (keydown)="onKey($event)" (mouseleave)="pressed.set(null)">
      <caption class="visually-hidden">
        {{
          caption()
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
                  [class.hit]="game().hit.includes(i)"
                  [class.wrong]="isWrongFlag(cell)"
                  [class.pressed]="pressedCells().has(i)"
                  [class.hinted]="hinted() === i"
                  [attr.data-number]="cellStyle() === 'plain' ? null : numberOf(cell)"
                  [tabindex]="i === activeCell() ? 0 : -1"
                  [attr.aria-label]="label(cell, i)"
                  (mousedown)="onPress(i, $event)"
                  (mouseenter)="onEnter(i, $event)"
                  (click)="onClick(i, $event)"
                  (contextmenu)="onContextMenu(i, $event)"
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
  `,
  styles: `
    :host {
      display: block;
      overflow-x: auto; /* an expert board scrolls inside its frame on a phone */
      padding: 4px; /* room for the focus ring, which overflow would cut off */
    }
    table {
      border-collapse: collapse;
      -webkit-user-select: none;
      user-select: none;
    }
    td {
      padding: 1px;
    }
    .cell {
      display: block;
      width: var(--cell);
      height: var(--cell);
      padding: 0;
      font-size: calc(var(--cell) * 0.6);
      font-weight: 700;
      line-height: 1;
      color: var(--text);
      background: var(--border);
      border: 1px solid var(--text-muted);
      border-radius: 0.1875rem;
      touch-action: manipulation; /* no double-tap zoom while tapping quickly */
    }
    .cell:hover:not(.open) {
      background: color-mix(in srgb, var(--border), var(--text) 12%);
    }
    .cell.open,
    .cell.pressed:not(.open) {
      background: transparent;
      border-color: var(--border);
    }
    .cell:focus-visible {
      position: relative; /* above the neighbours, so the whole ring shows */
      z-index: 1;
      outline-offset: 0;
    }
    .cell.hit {
      color: var(--bg);
      background: var(--danger);
    }
    .cell.wrong {
      color: var(--danger);
    }
    .cell.hinted {
      outline: 3px solid var(--ok);
      outline-offset: -1px;
    }
    /* A colour for each number, at least 4.5:1 on the page in both themes. */
    [data-number='1'] {
      color: light-dark(#1d4ed8, #8ab4ff);
    }
    [data-number='2'] {
      color: light-dark(#166534, #7ddc96);
    }
    [data-number='3'] {
      color: light-dark(#b3261e, #ff8a80);
    }
    [data-number='4'] {
      color: light-dark(#5b21b6, #c4a5ff);
    }
    [data-number='5'] {
      color: light-dark(#8a4b00, #f0b84a);
    }
    [data-number='6'] {
      color: light-dark(#0f6b64, #5fd6d0);
    }
    [data-number='7'] {
      color: light-dark(#9d174d, #ff9ecb);
    }
    [data-number='8'] {
      color: light-dark(#4b4b55, #c9c9d2);
    }
  `,
})
export class MinesweeperBoard {
  readonly game = input.required<Game>();
  readonly chording = input<Chording>('click');
  readonly cellSize = input(28);
  readonly cellStyle = input<CellStyle>('colours');
  /** Whether holding the mouse down shows the cells it would open. */
  readonly highlight = input(true);
  /** The cell the hint points at. */
  readonly hinted = input<number | null>(null);

  readonly opened = output<CellClick>();
  readonly flagged = output<number>();

  /** The cell in the tab order, and where the arrow keys move from. */
  readonly active = model(0);
  /** The cell the left mouse button is held down on. */
  readonly pressed = model<number | null>(null);

  // TypeScript-private: Angular's queries can't read a #private field.
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('cellButton');
  /** After a chord with both buttons, the click and menu events that follow are ignored. */
  #justChorded = false;

  protected readonly rowIndices = computed(() => [...Array(this.game().rows).keys()]);
  protected readonly colIndices = computed(() => [...Array(this.game().cols).keys()]);
  protected readonly caption = computed(
    () => `Minesweeper board, ${this.game().rows} rows by ${this.game().cols} columns`,
  );
  /** `active`, unless the board got smaller and that cell is gone. */
  protected readonly activeCell = computed(() =>
    this.active() < this.game().cells.length ? this.active() : 0,
  );

  protected readonly pressedCells = computed<ReadonlySet<number>>(() => {
    const index = this.pressed();
    const { cells, status } = this.game();
    if (index === null || !this.highlight() || status === 'won' || status === 'lost') {
      return new Set();
    }
    const targets = cells[index].open ? neighbours(this.game(), index) : [index];
    return new Set(targets.filter((i) => !cells[i].open && !cells[i].flagged));
  });

  focusCell(index: number): void {
    this.active.set(index);
    this.buttons()[index]?.nativeElement.focus();
  }

  protected onPress(index: number, event: MouseEvent): void {
    this.#justChorded = false;
    if (event.button === 0) {
      this.pressed.set(index);
    }
    // `buttons` is a sum: 1 for left and 2 for right, so 3 is both held down.
    if (this.chording() === 'both-buttons' && event.buttons === 3) {
      this.#justChorded = true;
      if (chordTargets(this.game(), index).length > 0) {
        this.opened.emit({ index, chord: true });
      }
    }
  }

  /** Keeps the highlight under the mouse while it's dragged with the button down. */
  protected onEnter(index: number, event: MouseEvent): void {
    if (event.buttons === 1) {
      this.pressed.set(index);
    }
  }

  protected onClick(index: number, event: MouseEvent): void {
    // Enter and Space also arrive as a click, with detail 0. A keyboard has no
    // two buttons to press, so there one click chords unless chording is off.
    const keyboard = event.detail === 0;
    if (this.#justChorded && !keyboard) {
      return;
    }
    const chord = this.chording() === 'click' || (keyboard && this.chording() !== 'off');
    this.opened.emit({ index, chord });
  }

  protected onContextMenu(index: number, event: Event): void {
    event.preventDefault(); // no browser menu on right-click
    if (!this.#justChorded) {
      this.flagged.emit(index);
    }
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return; // leave browser shortcuts like Ctrl+F alone
    }
    const { rows, cols } = this.game();
    const row = Math.floor(this.activeCell() / cols);
    const col = this.activeCell() % cols;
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
      this.focusCell(to[0] * cols + to[1]);
    } else if (event.key.toLowerCase() === 'f') {
      this.flagged.emit(this.activeCell());
    }
  }

  /** After a loss, a flag on a cell without a mine. */
  protected isWrongFlag(cell: Cell): boolean {
    return this.game().status === 'lost' && cell.flagged && !cell.mine;
  }

  protected numberOf(cell: Cell): number | null {
    return cell.open && !cell.mine && cell.around > 0 ? cell.around : null;
  }

  protected symbol(cell: Cell): string {
    if (this.isWrongFlag(cell)) {
      return '✕';
    }
    if (cell.flagged) {
      return '⚑';
    }
    if (cell.open && cell.mine) {
      return '✹';
    }
    const number = this.numberOf(cell);
    if (number === null) {
      return '';
    }
    return this.cellStyle() === 'letters' ? 'ABCDEFGH'[number - 1] : String(number);
  }

  /** What a screen reader says for a cell; the symbols alone mean nothing to it. */
  protected label(cell: Cell, index: number): string {
    const { cols, hit } = this.game();
    const where = `Row ${Math.floor(index / cols) + 1}, column ${(index % cols) + 1}`;
    if (this.isWrongFlag(cell)) {
      return `${where}, wrong flag`;
    }
    if (cell.flagged) {
      return `${where}, flagged`;
    }
    if (!cell.open) {
      return `${where}, closed`;
    }
    if (cell.mine) {
      return `${where}, ${hit.includes(index) ? 'the mine you hit' : 'mine'}`;
    }
    return `${where}, ${cell.around === 0 ? 'no' : cell.around} ${cell.around === 1 ? 'mine' : 'mines'} around`;
  }
}
