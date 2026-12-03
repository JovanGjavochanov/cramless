/**
 * For number inputs after validation: their value type is `number | null`
 * (empty gives null), but a `required` rule already rejected null. This makes
 * that explicit and fails loudly if it's ever called on an unvalidated form.
 */
export function requireNumber(value: number | null): number {
  if (value === null) {
    throw new Error('A required number is missing; the form should have been validated first.');
  }
  return value;
}
