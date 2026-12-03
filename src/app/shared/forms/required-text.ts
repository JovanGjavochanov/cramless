import {
  PathKind,
  required,
  SchemaPath,
  SchemaPathRules,
  validate,
} from '@angular/forms/signals';

/**
 * `required` for text: also rejects a value of only spaces. Plain `required`
 * accepts "   ", but saving trims it to "", which the storage validator then
 * rejects on the next load. `required` stays too, because it also puts the
 * `required` attribute on the input, which screen readers announce.
 */
export function requiredText<TPathKind extends PathKind = PathKind.Root>(
  path: SchemaPath<string, SchemaPathRules.Supported, TPathKind>,
  message: string,
): void {
  required(path, { message });
  // Only for non-empty values, so an empty field doesn't get the message twice.
  validate(path, ({ value }) =>
    value() !== '' && value().trim() === '' ? { kind: 'blank', message } : undefined,
  );
}
