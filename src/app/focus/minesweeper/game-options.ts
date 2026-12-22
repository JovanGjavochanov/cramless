import { Component, inject } from '@angular/core';
import { MinesweeperStore } from './minesweeper-store';
import { CELL_SIZES, CellStyle, Chording } from './saved-game-data';

/** The on/off options shown here; "no guessing" is next to the levels instead. */
type SwitchKey = 'showTimer' | 'highlight' | 'hotkeys' | 'middleClickNewGame';

/** The options that change how the game feels, saved as soon as they change. */
@Component({
  selector: 'app-game-options',
  template: `
    @let settings = store.settings();
    <div class="selects">
      <label for="cell-size">Cell size</label>
      <select id="cell-size" #size (change)="setSize(size.value)">
        @for (option of sizes; track option) {
          <option [value]="option" [selected]="option === settings.cellSize">
            {{ option }} px
          </option>
        }
      </select>

      <label for="cell-style">Numbers</label>
      <select id="cell-style" #look (change)="setStyle(look.value)">
        @for (option of styles; track option.id) {
          <option [value]="option.id" [selected]="option.id === settings.cellStyle">
            {{ option.label }}
          </option>
        }
      </select>

      <label for="chording">Chording</label>
      <select id="chording" #chord (change)="setChording(chord.value)">
        @for (option of chordings; track option.id) {
          <option [value]="option.id" [selected]="option.id === settings.chording">
            {{ option.label }}
          </option>
        }
      </select>
    </div>

    @for (option of switches; track option.key) {
      <label class="switch">
        <input
          type="checkbox"
          #box
          [checked]="settings[option.key]"
          (change)="setSwitch(option.key, box.checked)"
        />
        {{ option.label }}
      </label>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
    }
    .selects {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr); /* long options shrink on a phone */
      align-items: center;
      justify-items: start;
      gap: 0.5rem 1rem;
    }
    select {
      max-width: 100%;
      padding: 0.375rem;
      font: inherit;
      color: var(--text);
      background: var(--surface);
      border: 1px solid var(--text-muted);
      border-radius: 0.25rem;
    }
    .switch {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 1.75rem;
    }
  `,
})
export class GameOptions {
  protected readonly store = inject(MinesweeperStore);

  protected readonly sizes = CELL_SIZES;
  protected readonly styles: { id: CellStyle; label: string }[] = [
    { id: 'colours', label: 'A colour for each number' },
    { id: 'plain', label: 'One colour' },
    { id: 'letters', label: 'Letters (A is 1, B is 2…)' },
  ];
  protected readonly chordings: { id: Chording; label: string }[] = [
    { id: 'click', label: 'Click a number' },
    { id: 'both-buttons', label: 'Left and right button together' },
    { id: 'off', label: 'Off' },
  ];
  protected readonly switches: { key: SwitchKey; label: string }[] = [
    { key: 'showTimer', label: 'Show the timer' },
    { key: 'highlight', label: 'Show which cells a press would open' },
    { key: 'hotkeys', label: 'Single-key shortcuts' },
    { key: 'middleClickNewGame', label: 'Middle click on the board starts a new game' },
  ];

  protected setSwitch(key: SwitchKey, on: boolean): void {
    this.store.updateSettings({ [key]: on });
  }

  // A <select> gives back text, so look the option up instead of trusting it.
  protected setSize(value: string): void {
    const cellSize = CELL_SIZES.find((size) => String(size) === value);
    if (cellSize !== undefined) {
      this.store.updateSettings({ cellSize });
    }
  }

  protected setStyle(value: string): void {
    const style = this.styles.find((option) => option.id === value);
    if (style) {
      this.store.updateSettings({ cellStyle: style.id });
    }
  }

  protected setChording(value: string): void {
    const chording = this.chordings.find((option) => option.id === value);
    if (chording) {
      this.store.updateSettings({ chording: chording.id });
    }
  }
}
