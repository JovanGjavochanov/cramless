import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { readBackupFile, toBackupFile } from '../data/backup-file';
import { Backup } from '../core/models';
import { Theme, ThemeStore } from '../core/theme-store';
import { downloadFile } from '../shared/download-file';
import { BackupService } from './backup';

interface ChosenFile {
  name: string;
  backup: Backup;
}

/**
 * Backup download and import, and deleting everything. Everything lives in
 * this browser only, so a backup file is the only way to move or keep it.
 */
@Component({
  selector: 'app-settings-page',
  template: `
    <h1>Settings</h1>

    <section class="card" aria-labelledby="theme-heading">
      <h2 id="theme-heading">Appearance</h2>
      <div role="radiogroup" aria-labelledby="theme-heading">
        @for (option of themes; track option.id) {
          <label class="choice">
            <input
              type="radio"
              name="theme"
              [value]="option.id"
              [checked]="theme.theme() === option.id"
              (change)="theme.choose(option.id)"
            />
            {{ option.label }}
          </label>
        }
      </div>
    </section>

    <section class="card" aria-labelledby="export-heading">
      <h2 id="export-heading">Back up your data</h2>
      <p>
        Your data is stored only in this browser. Download a backup to keep it safe or move it to
        another device. It has everything except your Minesweeper records and options, and the light
        or dark choice.
      </p>
      <button type="button" (click)="download()">Download a backup</button>
    </section>

    <section class="card" aria-labelledby="import-heading">
      <h2 id="import-heading">Restore from a backup</h2>
      <p>
        <strong>This replaces all your current data</strong> with the file's: courses, projects,
        timetable, free time, plan, saved music and timer times.
      </p>
      <label for="backup-file">Backup file (.json)</label>
      <input
        #fileInput
        id="backup-file"
        type="file"
        accept=".json,application/json"
        [attr.aria-describedby]="importErrors().length > 0 ? 'import-errors' : null"
        (change)="readFile($event)"
      />
      @if (importErrors().length > 0) {
        <div id="import-errors" class="alert" role="alert">
          <p><strong>That file can't be restored, so nothing was changed.</strong></p>
          <ul>
            @for (problem of importErrors(); track problem) {
              <li>{{ problem }}</li>
            }
          </ul>
        </div>
      }
      @if (chosen(); as file) {
        <p id="restore-question">
          <strong>Replace your current data with {{ file.name }}?</strong> This can't be undone.
        </p>
        <div class="actions" role="group" aria-labelledby="restore-question">
          <button #restoreButton type="button" (click)="restore(file)">Yes, replace my data</button>
          <button type="button" class="secondary" (click)="cancelRestore()">Cancel</button>
        </div>
      }
      @if (restoreFailed()) {
        <div class="alert" role="alert">
          <p>
            <strong>The backup was opened, but it couldn't be saved.</strong> The browser's storage
            may be full or blocked. It's shown here, but some of it will be lost when you close the
            tab, so keep the backup file.
          </p>
        </div>
      }
    </section>

    <section class="card" aria-labelledby="delete-heading">
      <h2 id="delete-heading">Delete everything</h2>
      <p>Permanently removes all your data from this browser. This can't be undone.</p>
      @if (confirmingDelete()) {
        <p id="delete-question"><strong>Delete all your data?</strong></p>
        <div class="actions" role="group" aria-labelledby="delete-question">
          <button #confirmButton type="button" (click)="deleteAll()">Yes, delete everything</button>
          <button type="button" class="secondary" (click)="cancelDelete()">Cancel</button>
        </div>
      } @else {
        <button #deleteButton type="button" class="secondary" (click)="askDelete()">
          Delete all data
        </button>
      }
    </section>

    <!-- Always in the page, so screen readers announce it when the text changes. -->
    <p role="status" class="status">{{ status() }}</p>
  `,
  styles: `
    :host {
      max-width: 44rem;
    }
    .card {
      justify-items: start;
    }
    label[for] {
      font-weight: 600;
    }
    input[type='file'] {
      max-width: 100%;
      font: inherit;
    }
  `,
})
export class SettingsPage {
  protected readonly theme = inject(ThemeStore);
  protected readonly themes: { id: Theme; label: string }[] = [
    { id: 'system', label: 'Use device setting' },
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
  ];

  readonly #backup = inject(BackupService);
  readonly #injector = inject(Injector);

  /** What the last action did, read out by the status region. */
  protected readonly status = signal('');
  protected readonly importErrors = signal<string[]>([]);
  /** A checked backup file, waiting for the user's yes. */
  protected readonly chosen = signal<ChosenFile | null>(null);
  protected readonly restoreFailed = signal(false);
  protected readonly confirmingDelete = signal(false);

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');
  private readonly restoreButton = viewChild<ElementRef<HTMLButtonElement>>('restoreButton');
  private readonly confirmButton = viewChild<ElementRef<HTMLButtonElement>>('confirmButton');
  private readonly deleteButton = viewChild<ElementRef<HTMLButtonElement>>('deleteButton');

  protected download(): void {
    const backup = this.#backup.current();
    const name = `cramless-backup-${backup.name.slice(-10)}.json`;
    downloadFile(name, toBackupFile(backup), 'application/json');
    this.status.set(`Downloaded ${name}.`);
  }

  /** Checks the chosen file and asks. Nothing is replaced until restore(). */
  protected async readFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file === undefined) {
      return; // the picker was closed without choosing
    }
    const result = readBackupFile(await file.text());
    // Cleared, so choosing the same file again (after fixing it) fires `change` again.
    this.fileInput().nativeElement.value = '';
    // Whatever the last file left on the page is about that file, not this one.
    this.status.set('');
    this.restoreFailed.set(false);
    this.importErrors.set(result.ok ? [] : result.errors);
    this.chosen.set(result.ok ? { name: file.name, backup: result.value } : null);
    if (result.ok) {
      this.#focusAfterRender(() => this.restoreButton());
    }
  }

  protected restore({ name, backup }: ChosenFile): void {
    const saved = this.#backup.restore(backup);
    this.chosen.set(null);
    this.restoreFailed.set(!saved);
    if (saved) {
      const { courses, projects } = backup;
      this.status.set(
        `Restored ${count(courses.length, 'course')} and ${count(projects.length, 'project')} from ${name}.`,
      );
    }
    this.#focusAfterRender(() => this.fileInput());
  }

  protected cancelRestore(): void {
    this.chosen.set(null);
    this.status.set('Nothing was changed.');
    this.#focusAfterRender(() => this.fileInput());
  }

  protected askDelete(): void {
    this.confirmingDelete.set(true);
    // The button that had focus is gone; move focus to the question's first answer.
    this.#focusAfterRender(() => this.confirmButton());
  }

  protected cancelDelete(): void {
    this.confirmingDelete.set(false);
    this.#focusAfterRender(() => this.deleteButton());
  }

  protected deleteAll(): void {
    this.#backup.deleteAll();
    this.confirmingDelete.set(false);
    // An open restore question or error is about data that's gone now.
    this.chosen.set(null);
    this.restoreFailed.set(false);
    this.importErrors.set([]);
    this.status.set('All your data was deleted.');
    this.#focusAfterRender(() => this.deleteButton());
  }

  /** Focuses an element once the template has re-rendered and the element exists. */
  #focusAfterRender(element: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => element()?.nativeElement.focus(), { injector: this.#injector });
  }
}

/** "1 course", "5 courses". */
function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}
