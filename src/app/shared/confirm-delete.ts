import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

/**
 * A delete button that asks first. Pressing it shows the question with "Yes"
 * and "Cancel" in its place, and moves the focus along, since the pressed
 * button is gone. What "yes" does is up to the page.
 */
@Component({
  selector: 'app-confirm-delete',
  template: `
    @if (asking()) {
      <div class="ask" role="group" aria-labelledby="delete-question">
        <p id="delete-question">{{ question() }}</p>
        <div class="actions">
          <button #yes type="button" class="danger" (click)="confirmed.emit()">
            Yes, delete it
          </button>
          <button type="button" class="secondary" (click)="cancel()">Cancel</button>
        </div>
      </div>
    } @else {
      <button #start type="button" class="secondary" (click)="ask()">{{ label() }}</button>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 32rem;
      margin-top: 2rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border);
    }
    p {
      margin: 0 0 0.75rem;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    /* The light-mode red in both modes: 6.5:1 with white (see SettingsPage). */
    .danger {
      background: #b3261e;
    }
    .secondary {
      color: var(--text);
      background: transparent;
      border: 1px solid var(--text-muted);
    }
  `,
})
export class ConfirmDelete {
  readonly #injector = inject(Injector);

  /** The button's text, e.g. "Delete this course". */
  readonly label = input.required<string>();
  /** The question, saying what will be lost. */
  readonly question = input.required<string>();
  readonly confirmed = output();

  protected readonly asking = signal(false);

  private readonly yes = viewChild<ElementRef<HTMLButtonElement>>('yes');
  private readonly start = viewChild<ElementRef<HTMLButtonElement>>('start');

  protected ask(): void {
    this.asking.set(true);
    this.#focusAfterRender(() => this.yes());
  }

  protected cancel(): void {
    this.asking.set(false);
    this.#focusAfterRender(() => this.start());
  }

  /** Focuses a button once the template has re-rendered and the button exists. */
  #focusAfterRender(button: () => ElementRef<HTMLButtonElement> | undefined): void {
    afterNextRender(() => button()?.nativeElement.focus(), { injector: this.#injector });
  }
}
