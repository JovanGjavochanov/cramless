import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { LEVEL_NAMES, StandardLevel } from './minesweeper';
import { MinesweeperStore } from './minesweeper-store';
import { efficiency, RecordKey, speed } from './results';
import { RECORD_KEYS } from './saved-game-data';

/** The records for each level, and the last games. */
@Component({
  selector: 'app-game-records',
  imports: [DecimalPipe, PercentPipe],
  template: `
    @if (store.recordsStatus === 'corrupt') {
      <p>Your saved records couldn't be read, so they start again. A copy was kept.</p>
    }
    @if (store.saveFailed()) {
      <p role="alert">The browser didn't let Cramless save this. Records may be lost on reload.</p>
    }

    @if (records().length === 0) {
      <p>No records yet. Finish a game on Beginner, Intermediate or Expert to set the first.</p>
    } @else {
      <div class="scroll" tabindex="0" role="region" aria-label="Records">
        <table>
          <thead>
            <tr>
              <th scope="col">Level</th>
              <th scope="col">Won</th>
              <th scope="col">Best time</th>
              <th scope="col">3BV/s</th>
              <th scope="col">Efficiency</th>
              <th scope="col">Streak (best)</th>
            </tr>
          </thead>
          <tbody>
            @for (row of records(); track row.key) {
              <tr>
                <th scope="row">{{ row.name }}</th>
                <td>{{ row.won }} of {{ row.played }} ({{ row.won / row.played | percent }})</td>
                <td>
                  {{
                    row.bestTimeMs === null ? '–' : (row.bestTimeMs / 1000 | number: '1.3-3') + ' s'
                  }}
                </td>
                <td>{{ row.bestSpeed === null ? '–' : (row.bestSpeed | number: '1.2-2') }}</td>
                <td>{{ row.bestEfficiency === null ? '–' : (row.bestEfficiency | percent) }}</td>
                <td>{{ row.streak }} ({{ row.bestStreak }})</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (store.saved().recent.length > 0) {
      <h3>Last games</h3>
      <ol>
        @for (game of store.saved().recent; track $index) {
          <li>
            {{ game.won ? 'Won' : 'Lost' }}, {{ levelNames[game.level]
            }}{{ game.noGuessing ? ' (no guessing)' : '' }}:
            {{ game.timeMs / 1000 | number: '1.1-1' }} s
            @if (game.won) {
              · {{ speed(game) | number: '1.2-2' }} 3BV/s · {{ efficiency(game) | percent }}
            }
          </li>
        }
      </ol>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr); /* lets the table scroll instead of the page */
      gap: 0.75rem;
    }
    p,
    h3,
    ol {
      margin: 0;
    }
    .scroll {
      overflow-x: auto;
    }
    table {
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.375rem 1rem 0.375rem 0;
      text-align: left;
      white-space: nowrap;
      border-bottom: 1px solid var(--border);
    }
    tbody th {
      font-weight: 400;
    }
  `,
})
export class GameRecords {
  protected readonly store = inject(MinesweeperStore);

  protected readonly records = computed(() =>
    RECORD_KEYS.flatMap((key) => {
      const record = this.store.saved().records[key];
      return record === undefined ? [] : [{ key, name: recordName(key), ...record }];
    }),
  );

  protected readonly levelNames = LEVEL_NAMES;
  protected readonly speed = speed;
  protected readonly efficiency = efficiency;
}

function recordName(key: RecordKey): string {
  const level = key.replace('-no-guessing', '') as StandardLevel; // the key without its suffix is the level
  return key === level ? LEVEL_NAMES[level] : `${LEVEL_NAMES[level]}, no guessing`;
}
