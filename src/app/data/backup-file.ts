// Export and import of the user's data as a JSON file. The guidelines require
// it when data lives in localStorage: one browser on one device is easily lost.
//
// A backup uses the same shape as a preset, so there's one documented file
// format and one validator. The settings page will add the download and the
// file picker; these functions are the part that can be tested on its own.
import { Preset } from '../core/models';
import { ParseResult } from '../core/parse-result';
import { parsePreset } from './parse-preset';

/** The text of a backup file. Indented, so a person can read and diff it. */
export function toBackupFile(data: Preset): string {
  return JSON.stringify(data, null, 2);
}

/** Reads the text of a chosen file. Anything that isn't a valid backup gives errors, never a throw. */
export function readBackupFile(text: string): ParseResult<Preset> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['the file is not valid JSON'] };
  }
  return parsePreset(data);
}
