import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { readBackupFile, toBackupFile } from './backup-file';
import { parsePreset } from './parse-preset';

describe('backup files', () => {
  it('reads back exactly what it exported', () => {
    const preset = parsePreset(presetFile);
    if (!preset.ok) {
      throw new Error(preset.errors.join('\n'));
    }

    const result = readBackupFile(toBackupFile(preset.value));

    expect(result).toEqual({ ok: true, value: preset.value });
  });

  it.each(['', '{ "version": 1, ', 'not json at all'])(
    'rejects %j because it is not JSON',
    (text) => {
      expect(readBackupFile(text)).toEqual({ ok: false, errors: ['the file is not valid JSON'] });
    },
  );

  it('rejects valid JSON that is not a backup, with the reasons', () => {
    const result = readBackupFile('{ "version": 1, "name": "Mine" }');

    expect(result).toEqual({
      ok: false,
      errors: [
        'courses: expected a list',
        'projects: expected a list',
        'timetable: expected a list',
        'calendar: expected a list',
      ],
    });
  });
});
