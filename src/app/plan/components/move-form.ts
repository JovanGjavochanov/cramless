import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { IsoDate } from '../../core/models';
import { PlanStore } from '../plan-store';

/**
 * Where to move one session: every day before its deadline that has room. Only in
 * the page while it's open, so the days are worked out for one session, not for all.
 */
@Component({
  selector: 'app-move-form',
  imports: [DatePipe, FormField],
  template: `
    @if (places().length === 0) {
      <p #first tabindex="-1">There's no other day with room before the deadline.</p>
      <button type="button" class="secondary small" (click)="cancelled.emit()">Close</button>
    } @else {
      <form (submit)="move($event)">
        <label [for]="fieldId()">Move to</label>
        <select #first [id]="fieldId()" [formField]="dayForm.date">
          <option value="">Choose a day</option>
          @for (place of places(); track place.date) {
            <option [value]="place.date">
              {{ place.date | date: 'EEE d MMM' }}, {{ place.start }}
            </option>
          }
        </select>
        <div class="actions">
          <button type="submit" class="small" [disabled]="day().date === ''">Move</button>
          <button type="button" class="secondary small" (click)="cancelled.emit()">Cancel</button>
        </div>
      </form>
    }
  `,
  styles: `
    :host,
    form {
      display: grid;
      gap: 0.375rem;
      justify-items: start;
    }
    label {
      font-size: 0.875rem;
      font-weight: 600;
    }
    select {
      width: 100%;
    }
    .actions {
      gap: 0.25rem;
    }
  `,
})
export class MoveForm {
  readonly #plan = inject(PlanStore);

  readonly sessionId = input.required<string>();
  readonly moved = output<IsoDate>();
  readonly cancelled = output();

  protected readonly places = computed(() => this.#plan.movePlaces(this.sessionId()));
  protected readonly fieldId = computed(() => `move-${this.sessionId()}`);

  protected readonly day = signal({ date: '' });
  protected readonly dayForm = form(this.day);

  private readonly first = viewChild.required<ElementRef<HTMLElement>>('first');

  constructor() {
    // It opens from a button, so the keyboard continues in the form.
    afterNextRender(() => this.first().nativeElement.focus());
  }

  protected move(event: Event): void {
    event.preventDefault(); // no page load
    this.moved.emit(this.day().date);
  }
}
