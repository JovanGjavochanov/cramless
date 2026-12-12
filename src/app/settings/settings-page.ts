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
import { BackupService } from './backup';

/**
 * Backup download and import, and deleting everything. Everything lives in
 * this browser only, so a backup file is the only way to move or keep it.
 */
@Component({
  selector: 'app-settings-page',
  template: `
    <h1>Settings</h1>

    <section aria-labelledby="export-heading">
      <h2 id="export-heading">Back up your data</h2>
      <p>
        Cramless keeps everything in this browser only. Download a backup file to keep it safe or to
        move it to another device.
      </p>
      <button type="button" (click)="download()">Download a backup</button>
    </section>

    <section aria-labelledby="import-heading">
      <h2 id="import-heading">Restore from a backup</h2>
      <p>
        <strong>This replaces all your current data</strong> with the file's: courses, projects,
        free time and plan.
      </p>
      <label for="backup-file">Backup file (.json)</label>
      <input
        #fileInput
        id="backup-file"
        type="file"
        accept=".json,application/json"
        [attr.aria-describedby]="importErrors().length > 0 ? 'import-errors' : null"
        (change)="import($event)"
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
    </section>

    <section aria-labelledby="delete-heading">
      <h2 id="delete-heading">Delete everything</h2>
      <p>Removes all your data from this browser, back to the first run. It can't be undone.</p>
      @if (confirmingDelete()) {
        <p id="delete-question"><strong>Delete all your data?</strong></p>
        <div class="actions" role="group" aria-labelledby="delete-question">
          <button #confirmButton type="button" class="danger" (click)="deleteAll()">
            Yes, delete everything
          </button>
          <button type="button" class="secondary" (click)="cancelDelete()">Cancel</button>
        </div>
      } @else {
        <button #deleteButton type="button" class="danger" (click)="askDelete()">
          Delete all data
        </button>
      }
    </section>

    <!-- Always in the page, so screen readers announce it when the text changes. -->
    <p role="status" class="status">{{ status() }}</p>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.5rem;
    }
    h1,
    h2,
    p {
      margin: 0;
    }
    h2 {
      font-size: 1.25rem;
    }
    section {
      display: grid;
      justify-items: start;
      gap: 0.5rem;
    }
    label {
      font-weight: 700;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    /* Not var(--danger): in dark mode that's a light red, and white text on it is 2:1.
       This red is the light-mode one, 6.5:1 with white, in both modes. */
    .danger {
      background: #b3261e;
    }
    .secondary {
      color: var(--text);
      background: transparent;
      border: 1px solid var(--text-muted);
    }
    .alert {
      padding: 0.75rem 1rem;
      border: 2px solid var(--danger);
      border-radius: 0.5rem;
    }
    .alert ul {
      margin: 0.25rem 0 0;
    }
    .status:empty {
      display: none;
    }
  `,
})
export class SettingsPage {
  readonly #backup = inject(BackupService);
  readonly #injector = inject(Injector);

  /** What the last action did, read out by the status region. */
  protected readonly status = signal('');
  protected readonly importErrors = signal<string[]>([]);
  protected readonly confirmingDelete = signal(false);

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');
  private readonly confirmButton = viewChild<ElementRef<HTMLButtonElement>>('confirmButton');
  private readonly deleteButton = viewChild<ElementRef<HTMLButtonElement>>('deleteButton');

  protected download(): void {
    const backup = this.#backup.current();
    const blob = new Blob([toBackupFile(backup)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    // A temporary link with `download` makes the browser save the file instead of opening it.
    const link = document.createElement('a');
    link.href = url;
    link.download = `cramless-backup-${backup.name.slice(-10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    this.status.set(`Downloaded ${link.download}.`);
  }

  protected async import(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file === undefined) {
      return; // the picker was closed without choosing
    }
    const result = readBackupFile(await file.text());
    // Cleared, so choosing the same file again (after fixing it) fires `change` again.
    this.fileInput().nativeElement.value = '';
    if (!result.ok) {
      this.importErrors.set(result.errors);
      this.status.set('');
      return;
    }
    this.#backup.restore(result.value);
    this.importErrors.set([]);
    const { courses, projects } = result.value;
    this.status.set(
      `Restored ${count(courses.length, 'course')} and ${count(projects.length, 'project')} from ${file.name}.`,
    );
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
    this.status.set('All your data was deleted.');
    this.#focusAfterRender(() => this.deleteButton());
  }

  /** Focuses a button once the template has re-rendered and the button exists. */
  #focusAfterRender(button: () => ElementRef<HTMLButtonElement> | undefined): void {
    afterNextRender(() => button()?.nativeElement.focus(), { injector: this.#injector });
  }
}

/** "1 course", "5 courses". */
function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}
