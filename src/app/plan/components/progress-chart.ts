import { Component, computed, input } from '@angular/core';
import { formatHours } from '../../courses/course-summary';
import { CourseProgress } from '../course-progress';

/** The parts of a bar, in the order they're drawn. */
const PARTS = [
  { key: 'done', label: 'Done', note: 'done' },
  { key: 'planned', label: 'Planned', note: 'planned' },
  { key: 'unplaced', label: 'No place yet', note: 'without a place' },
] as const;

/**
 * Hours of work per course as horizontal bars, done against planned. All bars share one
 * scale, so a longer bar is more work. The bars are plain elements with a width in
 * percent; the text next to each says the same numbers, so the bars themselves are
 * hidden from screen readers.
 */
@Component({
  selector: 'app-progress-chart',
  template: `
    <ul class="legend" aria-hidden="true">
      @for (part of parts; track part.key) {
        <li><span [class]="'swatch ' + part.key"></span>{{ part.label }}</li>
      }
    </ul>
    <ul class="bars">
      @for (row of bars(); track row.id) {
        <li>
          <p class="name">
            <strong>{{ row.name }}</strong>&ngsp;
            <span class="percent">{{ row.percent }}% done</span>
          </p>
          <div class="bar" aria-hidden="true">
            @for (part of row.parts; track part.key) {
              <span [class]="part.key" [style.width.%]="part.width"></span>
            }
          </div>
          <p class="numbers">{{ row.text }}</p>
        </li>
      }
    </ul>
  `,
  styles: `
    :host,
    .bars {
      display: grid;
      gap: 0.875rem;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      font-size: 0.8125rem;
      color: var(--text-muted);
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: 0.375rem;
    }
    .swatch {
      width: 0.875rem;
      height: 0.875rem;
    }
    .bars li {
      display: grid;
      gap: 0.25rem;
    }
    .name {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      font-size: 0.9375rem;
    }
    .percent {
      flex: none;
      font-variant-numeric: tabular-nums;
    }
    .numbers {
      font-size: 0.8125rem;
      color: var(--text-muted);
    }
    .bar {
      display: flex;
      gap: 2px;
      height: 0.875rem;
    }
    /* One colour from full to light to empty, so the parts also differ without colour. */
    .done,
    .planned,
    .unplaced {
      box-sizing: border-box;
      border: 1px solid var(--violet-ink);
      border-radius: 0.1875rem;
    }
    .done {
      background: var(--violet-ink);
    }
    .planned {
      background: var(--violet-soft);
    }
    .unplaced {
      border-color: var(--border-strong);
      background: repeating-linear-gradient(
        135deg,
        transparent 0 4px,
        var(--border-strong) 4px 5px
      );
    }
  `,
})
export class ProgressChart {
  readonly rows = input.required<CourseProgress[]>();

  protected readonly parts = PARTS;

  protected readonly bars = computed(() => {
    const longest = Math.max(...this.rows().map((row) => row.total));
    return this.rows().map((row) => {
      const parts = PARTS.filter((part) => row[part.key] > 0);
      return {
        id: row.id,
        name: row.name,
        // Rounded down, so 100% only shows when everything is done.
        percent: Math.floor((row.done / row.total) * 100),
        parts: parts.map(({ key }) => ({ key, width: (row[key] / longest) * 100 })),
        // "2 hours done, 6 hours planned"
        text: parts.map(({ key, note }) => `${formatHours(row[key] / 60)} ${note}`).join(', '),
      };
    });
  });
}
