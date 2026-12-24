// Export and import of the user's data as a JSON file. The guidelines require
// it when data lives in localStorage: one browser on one device is easily lost.
//
// A backup is a preset plus optional fields (the free time, the plan, the saved
// music and the timer), so there's one documented file format, and a preset file
// can be imported as a backup too. Every part is checked by the validator that already checks it
// in storage. These functions are the part that can be tested on its own; the
// settings page adds the download and the file picker.
import { Backup } from '../core/models';
import { ParseResult } from '../core/parse-result';
import { parseLength } from '../focus/timer-length';
import { parseSavedMusic } from '../music/music';
import { parseAvailability, parsePreset, parseSessions } from './parse-preset';

/** The text of a backup file. Indented, so a person can read and diff it. */
export function toBackupFile(data: Backup): string {
  return JSON.stringify(data, null, 2);
}

/** Reads the text of a chosen file. Anything that isn't a valid backup gives errors, never a throw. */
export function readBackupFile(text: string): ParseResult<Backup> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['the file is not valid JSON'] };
  }
  const preset = parsePreset(data);
  if (!preset.ok) {
    return preset;
  }
  // parsePreset succeeded, so data is an object; read the optional parts from it.
  const root = data as Record<string, unknown>;
  const backup: Backup = { ...preset.value };
  const errors: string[] = [];

  if (root['availability'] !== undefined) {
    const availability = parseAvailability(root['availability']);
    if (availability.ok) {
      backup.availability = availability.value;
    } else {
      errors.push(...availability.errors.map((e) => `availability: ${e}`));
    }
  }
  if (root['sessions'] !== undefined) {
    const sessions = parseSessions(root['sessions']);
    if (sessions.ok) {
      backup.sessions = sessions.value;
    } else {
      errors.push(...sessions.errors.map((e) => `sessions: ${e}`));
    }
  }
  // The errors of these two already start with what they're about.
  if (root['music'] !== undefined) {
    const music = parseSavedMusic(root['music']);
    if (music.ok) {
      backup.music = music.value;
    } else {
      errors.push(...music.errors);
    }
  }
  if (root['timer'] !== undefined) {
    const timer = parseLength(root['timer']);
    if (timer.ok) {
      backup.timer = timer.value;
    } else {
      errors.push(...timer.errors);
    }
  }
  return errors.length === 0 ? { ok: true, value: backup } : { ok: false, errors };
}
