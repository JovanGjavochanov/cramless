/** Thrown when the preset file downloads fine but fails the validator; carries every problem. */
export class PresetInvalidError extends Error {
  constructor(readonly problems: string[]) {
    super('The preset file is not valid');
  }
}
