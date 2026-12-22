import { Component, linkedSignal, input, output } from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  max,
  min,
  required,
  schema,
  validate,
} from '@angular/forms/signals';
import { FieldErrors, showErrors } from '../../shared/forms/field-errors';
import { BoardSize, CUSTOM_LIMITS, maxMines } from './minesweeper';

interface CustomBoardValue {
  cols: number | null;
  rows: number | null;
  mines: number | null;
}

const customBoardSchema = schema<CustomBoardValue>((board) => {
  const { cols, rows } = CUSTOM_LIMITS;
  const colsMessage = `Enter a width from ${cols.min} to ${cols.max}.`;
  required(board.cols, { message: colsMessage });
  min(board.cols, cols.min, { message: colsMessage });
  max(board.cols, cols.max, { message: colsMessage });
  const rowsMessage = `Enter a height from ${rows.min} to ${rows.max}.`;
  required(board.rows, { message: rowsMessage });
  min(board.rows, rows.min, { message: rowsMessage });
  max(board.rows, rows.max, { message: rowsMessage });

  // How many mines fit depends on the other two fields, so this one is computed.
  validate(board.mines, ({ value, valueOf }) => {
    const most = maxMines(valueOf(board.rows) ?? rows.min, valueOf(board.cols) ?? cols.min);
    const mines = value();
    return mines === null || mines < 1 || mines > most
      ? { kind: 'mines', message: `Enter from 1 to ${most} mines for this size.` }
      : undefined;
  });
  for (const field of [board.cols, board.rows, board.mines]) {
    validate(field, ({ value }) =>
      value() !== null && !Number.isInteger(value())
        ? { kind: 'whole', message: 'Use a whole number.' }
        : undefined,
    );
  }
});

/** The size and mines of a custom board. */
@Component({
  selector: 'app-custom-board-form',
  imports: [FormRoot, FormField, FieldErrors],
  template: `
    <form class="form" [formRoot]="boardForm">
      @for (field of fields; track field.key) {
        @let state = boardForm[field.key]();
        <div class="field">
          <label [for]="'custom-' + field.key">{{ field.label }}</label>
          <input
            [id]="'custom-' + field.key"
            type="number"
            inputmode="numeric"
            [formField]="boardForm[field.key]"
            [attr.aria-describedby]="'custom-' + field.key + '-errors'"
            [attr.aria-invalid]="showErrors(state)"
          />
          <app-field-errors [id]="'custom-' + field.key + '-errors'" [state]="state" />
        </div>
      }
      <button type="submit">Use this board</button>
    </form>
  `,
  styles: `
    .form {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
    }
    .field {
      width: 7rem;
    }
  `,
})
export class CustomBoardForm {
  readonly board = input.required<BoardSize>();
  readonly saved = output<BoardSize>();

  readonly #model = linkedSignal<CustomBoardValue>(() => ({ ...this.board() }));

  readonly boardForm = form(this.#model, customBoardSchema, {
    submission: {
      action: async (submitted) => {
        const { cols, rows, mines } = submitted().value();
        // Always true here, as the schema refuses empty fields; TypeScript can't know that.
        if (cols !== null && rows !== null && mines !== null) {
          this.saved.emit({ cols, rows, mines });
        }
        return undefined;
      },
      onInvalid: (submitted) => submitted().errorSummary()[0]?.fieldTree().focusBoundControl(),
    },
  });

  protected readonly fields = [
    { key: 'cols', label: 'Width' },
    { key: 'rows', label: 'Height' },
    { key: 'mines', label: 'Mines' },
  ] as const;
  protected readonly showErrors = showErrors;
}
