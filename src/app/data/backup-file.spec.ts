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

describe('backup files with the optional parts', () => {
  function presetValue() {
    const preset = parsePreset(presetFile);
    if (!preset.ok) {
      throw new Error(preset.errors.join('\n'));
    }
    return preset.value;
  }

  it('reads back every optional part', () => {
    const backup = {
      ...presetValue(),
      availability: {
        blocks: [{ id: 'b1', weekday: 'mon' as const, start: '18:00', end: '20:00' }],
        busyDays: [{ date: '2026-12-24', reason: 'Family' }],
        calendar: [],
      },
      sessions: [
        {
          id: 's1',
          target: { kind: 'topic' as const, courseId: 'csci-3401', topicId: 'ds-lesson-1' },
          date: '2026-12-14',
          start: '18:00',
          minutes: 60,
          status: 'missed' as const,
          pinned: false,
        },
      ],
      music: [{ kind: 'video' as const, id: 'n61ULEU7CO0', name: 'Lofi' }],
      timer: {
        length: 'custom' as const,
        custom: {
          focusMinutes: 40,
          shortBreakMinutes: 8,
          longBreakMinutes: 20,
          roundsBeforeLongBreak: 4,
        },
      },
    };

    expect(readBackupFile(toBackupFile(backup))).toEqual({ ok: true, value: backup });
  });

  it('says which optional part is broken', () => {
    const text = JSON.stringify({
      ...presetValue(),
      availability: { blocks: 'none', busyDays: [], calendar: [] },
      sessions: [{ id: 's1' }],
      music: [{ kind: 'video', id: '"><script>', name: 'Bad id' }],
      timer: { length: 'forever' },
    });

    const result = readBackupFile(text);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.startsWith('availability: '))).toBe(true);
      expect(result.errors.some((e) => e.startsWith('sessions: '))).toBe(true);
      expect(result.errors.some((e) => e.startsWith('music: '))).toBe(true);
      expect(result.errors.some((e) => e.startsWith('timer length: '))).toBe(true);
    }
  });
});
