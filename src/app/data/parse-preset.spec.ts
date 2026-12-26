import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { isIsoDate, isLocalTime } from './formats';
import { parseAvailability, parsePreset, parseSessions } from './parse-preset';

/** A fresh copy of the real preset, so each test can break it in one place. */
function copyPreset() {
  return structuredClone(presetFile);
}

/** The error list, or [] when the data is valid. */
function errorsOf(data: unknown): string[] {
  const result = parsePreset(data);
  return result.ok ? [] : result.errors;
}

describe('parsePreset', () => {
  it('accepts the real UACS preset', () => {
    const result = parsePreset(presetFile);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.courses.map((course) => course.code)).toEqual([
        'CSCI-3401',
        'CSCI-3511',
        'CSCI-3701',
        'CSCI-3711',
        'CSCI-3801',
      ]);
      expect(result.value.timetable).toHaveLength(8);
    }
  });

  it.each([null, [], 'text', 42])('rejects %j because it is not an object', (data) => {
    expect(errorsOf(data)).toEqual(['preset: expected an object']);
  });

  it('rejects a file from a different version', () => {
    const data = copyPreset();
    const root: Record<string, unknown> = data;
    root['version'] = 2;

    expect(errorsOf(data)).toEqual(['version: expected 1']);
  });

  it('names the path of a missing field', () => {
    const data = copyPreset();
    const course: Record<string, unknown> = data.courses[0];
    delete course['name'];

    expect(errorsOf(data)).toEqual(['courses[0].name: expected a non-empty string']);
  });

  it('rejects a number written as a string', () => {
    const data = copyPreset();
    const course: Record<string, unknown> = data.courses[1];
    course['ects'] = '6';

    expect(errorsOf(data)).toEqual(['courses[1].ects: expected a number from 1 to 30']);
  });

  it('reports every problem at once, not only the first', () => {
    const data = copyPreset();
    const topic: Record<string, unknown> = data.courses[2].topics[0];
    topic['estimatedHours'] = -1;
    topic['status'] = 'done';

    expect(errorsOf(data)).toEqual([
      'courses[2].topics[0].estimatedHours: expected a number from 0.5 to 200',
      'courses[2].topics[0].status: expected one of not-started, learning, confident',
    ]);
  });

  it('accepts a missing exam date but checks one that is given', () => {
    const data = copyPreset();
    const course: Record<string, unknown> = data.courses[0];
    course['exam'] = { date: '2027-01-20', start: '25:00' };

    expect(errorsOf(data)).toEqual(['courses[0].exam.start: expected a time like "16:00"']);
  });

  it('rejects a day that does not exist', () => {
    const data = copyPreset();
    data.calendar[0].start = '2027-02-30';
    data.calendar[0].end = '2027-02-30';

    expect(errorsOf(data)).toEqual([
      'calendar[0].start: expected a date like "2027-01-18"',
      'calendar[0].end: expected a date like "2027-01-18"',
    ]);
  });

  it('rejects a calendar period that ends before it starts', () => {
    const data = copyPreset();
    data.calendar[1].end = '2026-12-01';

    expect(errorsOf(data)).toEqual(['calendar[1]: end is before start']);
  });

  it('rejects a class that ends before it starts', () => {
    const data = copyPreset();
    data.timetable[0].end = '15:00';

    expect(errorsOf(data)).toEqual([
      "timetable[0]: end must be after start (a block can't run past midnight)",
    ]);
  });

  it('rejects grade weights that do not add up to 100', () => {
    const data = copyPreset();
    data.courses[2].gradeComponents[0].weight = 30;

    expect(errorsOf(data)).toEqual([
      'courses[2].gradeComponents: weights add up to 90, expected 100',
    ]);
  });

  it('rejects two topics with the same id in one course', () => {
    const data = copyPreset();
    data.courses[1].topics[1].id = data.courses[1].topics[0].id;

    expect(errorsOf(data)).toEqual(['courses[1].topics: duplicate id "db2-intro"']);
  });

  it('accepts a course without a semester, and rejects one that does not exist', () => {
    const data = copyPreset();
    const { semester: _semester, ...without } = data.courses[0];
    expect(errorsOf({ ...data, courses: [without, ...data.courses.slice(1)] })).toEqual([]);

    data.courses[0].semester = 9;
    expect(errorsOf(data)).toEqual(['courses[0].semester: expected one of 1, 2, 3, 4, 5, 6, 7, 8']);
  });

  it('rejects a class for a course that is not in the file', () => {
    const data = copyPreset();
    data.timetable[2].courseId = 'csci-9999';

    expect(errorsOf(data)).toEqual(['timetable[2].courseId: no course with id "csci-9999"']);
  });
});

describe('isIsoDate', () => {
  it.each([
    ['2027-01-18', true],
    ['2028-02-29', true], // leap year
    ['2027-02-29', false], // not a leap year
    ['2100-02-29', false], // divisible by 100: not a leap year
    ['2000-02-29', true], // divisible by 400: a leap year
    ['2027-04-31', false], // April has 30 days
    ['2027-13-01', false],
    ['2027-1-18', false], // must be zero-padded
    ['18.01.2027', false],
  ])('%s → %s', (value, expected) => {
    expect(isIsoDate(value)).toBe(expected);
  });
});

describe('isLocalTime', () => {
  it.each([
    ['00:00', true],
    ['09:30', true],
    ['23:59', true],
    ['24:00', false],
    ['9:30', false], // must be zero-padded
    ['12:60', false],
  ])('%s → %s', (value, expected) => {
    expect(isLocalTime(value)).toBe(expected);
  });
});

describe('parseAvailability', () => {
  function availability(changes: Record<string, unknown>): unknown {
    return {
      blocks: [{ id: 'b1', weekday: 'tue', start: '18:00', end: '21:00' }],
      busyDays: [{ date: '2026-12-31', reason: "New Year's Eve" }],
      calendar: [{ name: 'Winter break', kind: 'break', start: '2026-12-25', end: '2027-01-08' }],
      ...changes,
    };
  }

  function errorsOfAvailability(data: unknown): string[] {
    const result = parseAvailability(data);
    return result.ok ? [] : result.errors;
  }

  it('accepts valid availability, with or without a reason for a busy day', () => {
    expect(errorsOfAvailability(availability({}))).toEqual([]);
    expect(errorsOfAvailability(availability({ busyDays: [{ date: '2026-12-31' }] }))).toEqual([]);
  });

  it('accepts a daily limit, or none (data saved before it existed)', () => {
    const result = parseAvailability(availability({ dailyLimitHours: 3.5 }));

    expect(result.ok && result.value.dailyLimitHours).toBe(3.5);
    expect(errorsOfAvailability(availability({}))).toEqual([]);
  });

  it('rejects a daily limit that is not a number in range', () => {
    const expected = ['dailyLimitHours: expected a number from 0.5 to 16'];

    expect(errorsOfAvailability(availability({ dailyLimitHours: 0 }))).toEqual(expected);
    expect(errorsOfAvailability(availability({ dailyLimitHours: 20 }))).toEqual(expected);
    expect(errorsOfAvailability(availability({ dailyLimitHours: '3' }))).toEqual(expected);
  });

  it('rejects overlapping blocks', () => {
    const blocks = [
      { id: 'b1', weekday: 'tue', start: '18:00', end: '21:00' },
      { id: 'b2', weekday: 'tue', start: '20:00', end: '22:00' },
    ];

    expect(errorsOfAvailability(availability({ blocks }))).toEqual([
      'blocks[0] and blocks[1] overlap (Tuesday 18:00–21:00, Tuesday 20:00–22:00)',
    ]);
  });

  it('rejects a block past midnight and a weekday that does not exist', () => {
    const blocks = [{ id: 'b1', weekday: 'tuesday', start: '23:00', end: '01:00' }];

    expect(errorsOfAvailability(availability({ blocks }))).toEqual([
      'blocks[0].weekday: expected one of mon, tue, wed, thu, fri, sat, sun',
      "blocks[0]: end must be after start (a block can't run past midnight)",
    ]);
  });

  it('rejects the same busy day twice and a blank reason', () => {
    const busyDays = [{ date: '2026-12-31' }, { date: '2026-12-31', reason: ' ' }];

    expect(errorsOfAvailability(availability({ busyDays }))).toEqual([
      'busyDays[1].reason: expected a non-empty string',
      'busyDays: "2026-12-31" is listed twice',
    ]);
  });
});

describe('parseSessions', () => {
  const session = {
    id: '2026-12-08-18:00',
    target: { kind: 'topic', courseId: 'csci-3401', topicId: 'l1' },
    date: '2026-12-08',
    start: '18:00',
    minutes: 60,
    status: 'missed',
    pinned: false,
  };

  function errorsOfSessions(data: unknown): string[] {
    const result = parseSessions(data);
    return result.ok ? [] : result.errors;
  }

  it('accepts topic, project and review sessions', () => {
    const project = { ...session, id: 'p', target: { kind: 'project', projectId: 'ip-cramless' } };
    const review = { ...session, id: 'r', target: { kind: 'review', courseId: 'csci-3401' } };

    expect(parseSessions([session, project, review])).toEqual({
      ok: true,
      value: [session, project, review],
    });
  });

  it('rejects a status, target or time that the app does not know', () => {
    const broken = {
      ...session,
      status: 'skipped',
      target: { kind: 'topic', courseId: 'csci-3401' },
      start: '25:00',
      pinned: 'no',
    };

    expect(errorsOfSessions([broken])).toEqual([
      'sessions[0].target.topicId: expected a non-empty string',
      'sessions[0].pinned: expected true or false',
      'sessions[0].start: expected a time like "16:00"',
      'sessions[0].status: expected one of planned, done, missed',
    ]);
  });

  it('rejects anything that is not a list, and two sessions with the same id', () => {
    expect(errorsOfSessions({})).toEqual(['sessions: expected a list']);
    expect(errorsOfSessions([session, session]).length).toBe(1);
  });
});
