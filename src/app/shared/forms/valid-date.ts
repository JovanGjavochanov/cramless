import { PathKind, SchemaPath, SchemaPathRules, validate } from '@angular/forms/signals';
import { LIMITS } from '../../core/limits';
import { isIsoDate } from '../../data/parse-preset';

/**
 * Checks a date input with the same rule as the saved data. The browser accepts
 * a year like 20277 in <input type="date">, but the storage validator rejects
 * it, so without this one typo made the whole list unreadable on the next load.
 * An empty date is left to the form: some dates are optional.
 */
export function validDate<TPathKind extends PathKind = PathKind.Root>(
  path: SchemaPath<string, SchemaPathRules.Supported, TPathKind>,
): void {
  const { min, max } = LIMITS.date;
  validate(path, ({ value }) => {
    const date = value();
    // "YYYY-MM-DD" strings compare like the dates they stand for.
    return date === '' || (isIsoDate(date) && date >= min && date <= max)
      ? undefined
      : { kind: 'date', message: 'Check the year: it must be from 2020 to 2035.' };
  });
}
