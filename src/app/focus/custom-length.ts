import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { FieldErrors, showErrors } from '../shared/forms/field-errors';
import { lengthFormValue, lengthSchema, settingsFromForm } from './length-form';
import { TimerService } from './timer-service';

/** The student's own minutes of focus and break. */
@Component({
  selector: 'app-custom-length',
  imports: [FormRoot, FormField, FieldErrors],
  template: `
    <form class="form" [formRoot]="lengthForm">
      <div class="row">
        <div class="field">
          <label for="focus-minutes">Focus (minutes)</label>
          <input
            id="focus-minutes"
            type="number"
            inputmode="numeric"
            [formField]="lengthForm.focusMinutes"
            aria-describedby="focus-minutes-errors"
            [attr.aria-invalid]="showErrors(lengthForm.focusMinutes())"
          />
          <app-field-errors id="focus-minutes-errors" [state]="lengthForm.focusMinutes()" />
        </div>
        <div class="field">
          <label for="break-minutes">Break (minutes)</label>
          <input
            id="break-minutes"
            type="number"
            inputmode="numeric"
            [formField]="lengthForm.shortBreakMinutes"
            aria-describedby="break-minutes-errors"
            [attr.aria-invalid]="showErrors(lengthForm.shortBreakMinutes())"
          />
          <app-field-errors id="break-minutes-errors" [state]="lengthForm.shortBreakMinutes()" />
        </div>
        <div class="field">
          <label for="long-break-minutes">Long break (minutes)</label>
          <input
            id="long-break-minutes"
            type="number"
            inputmode="numeric"
            [formField]="lengthForm.longBreakMinutes"
            aria-describedby="long-break-hint long-break-minutes-errors"
            [attr.aria-invalid]="showErrors(lengthForm.longBreakMinutes())"
          />
          <app-field-errors
            id="long-break-minutes-errors"
            [state]="lengthForm.longBreakMinutes()"
          />
        </div>
      </div>
      <p id="long-break-hint" class="hint">
        The long break comes after every {{ timer.settings().roundsBeforeLongBreak }} rounds.
      </p>
      <div class="actions">
        <button type="submit">Use these times</button>
      </div>
    </form>
    <p role="status">{{ announcement() }}</p>
  `,
})
export class CustomLength {
  protected readonly timer = inject(TimerService);

  /** Starts from the times used last. */
  readonly #model = signal(lengthFormValue(this.timer.custom()));

  protected readonly lengthForm = form(this.#model, lengthSchema, {
    submission: {
      action: async (submitted) => {
        const custom = settingsFromForm(submitted().value());
        this.timer.useCustom(custom);
        this.announcement.set(
          `Now using ${custom.focusMinutes} min of focus, ${custom.shortBreakMinutes} min breaks and a ${custom.longBreakMinutes} min long break.`,
        );
        return undefined;
      },
      onInvalid: (submitted) => {
        this.announcement.set('');
        submitted().errorSummary()[0]?.fieldTree().focusBoundControl();
      },
    },
  });

  protected readonly announcement = signal('');
  protected readonly showErrors = showErrors;
}
